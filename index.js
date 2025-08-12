const express = require("express");
const cors = require("cors");
const axios = require("axios");
const dotenv = require("dotenv");
dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Gemini API Endpoint
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;

const { MongoClient, ServerApiVersion } = require("mongodb");
const uri = `mongodb+srv://${process.env.DB_NAME}:${process.env.DB_PASSWORD}@cluster0.1mv6arg.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const chatCollection = client.db("allchat").collection("chats");

    app.get("/allchats", async (req, res) => {
      const result = await chatCollection.find().toArray();
      res.send(result);
    });

    app.post("/api/chat", async (req, res) => {
      const { userid, messages } = req.body;

      if (!userid) {
        return res.send({ error: "user id required" });
      }

      try {
        const newmessage = messages.map((msg) => ({
          userid,
          sender: msg.sender,
          text: msg.text,
          createdAt: new Date(),
        }));

        await chatCollection.insertMany(newmessage);

        const chatHistory = await chatCollection
          .find({ userid })
          .sort({ createdAt: 1 })
          .toArray();

        const prompt = chatHistory
          .map((msg) => `${msg.sender === "user" ? "User" : "Ai"}: ${msg.text}`)
          .join("\n");
        const geminiRes = await axios.post(GEMINI_API_URL, {
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        });

        const reply =
          geminiRes.data.candidates?.[0]?.content?.parts?.[0]?.text ||
          "Sorry, I couldn't generate a response.";

        await chatCollection.insertOne({
          userid,
          sender: "Ai",
          text: reply,
          createdAt: new Date(),
        });
        res.send({ reply });
      } catch (error) {
        console.error(
          "Gemini API Error:",
          error?.response?.data || error.message
        );
        res.send({ error: "Gemini API call failed" });
      }
    });

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Gemini Chatbot Backend Running");
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
