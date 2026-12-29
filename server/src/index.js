import "dotenv/config";
import app from "./app.js";
import { connectToDatabase } from "./database.js";

const port = process.env.PORT || 5000;
await connectToDatabase();
console.log("Connected to MongoDB");
app.listen(port, () => console.log(`API listening on port ${port}`));
