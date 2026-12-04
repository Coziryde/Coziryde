
const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// Make the files inside the public folder available to the browser.
app.use(express.static(path.join(__dirname, "public")));

// Start the website.
app.listen(PORT, () => {
    console.log(`Coziryde is running at http://localhost:${PORT}`);
});
