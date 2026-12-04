
const express = require("express");
const path = require("path");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const fs = require("fs");

const app = express();
const PORT = 3000;

const usersFile = path.join(__dirname, "users.json");

// Read the saved users.
function getUsers() {
    if (!fs.existsSync(usersFile)) {
        fs.writeFileSync(usersFile, "[]");
    }

    const users = fs.readFileSync(usersFile, "utf8");
    return JSON.parse(users);
}

// Save users to the file.
function saveUsers(users) {
    fs.writeFileSync(usersFile, JSON.stringify(users, null, 4));
}

// Allow the server to read form and JSON data.
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Keep track of logged-in users.
app.use(session({
    secret: process.env.SESSION_SECRET || "coziryde-local-development-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Make website files available.
app.use(express.static(path.join(__dirname, "public")));

// Register a new user.
app.post("/api/register", async (req, res) => {
    try {
        const name = req.body.name.trim();
        const email = req.body.email.trim().toLowerCase();
        const password = req.body.password;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "Please fill in all fields."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const users = getUsers();

        const existingUser = users.find(user => user.email === email);

        if (existingUser) {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        // Hash the password before saving it.
        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = {
            id: Date.now().toString(),
            name: name,
            email: email,
            password: hashedPassword
        };

        users.push(newUser);
        saveUsers(users);

        req.session.userId = newUser.id;

        res.status(201).json({
            message: "Account created successfully!",
            name: newUser.name
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// Log in an existing user.
app.post("/api/login", async (req, res) => {
    try {
        const email = req.body.email.trim().toLowerCase();
        const password = req.body.password;

        const users = getUsers();

        const user = users.find(item => item.email === email);

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        req.session.userId = user.id;

        res.json({
            message: "Login successful!",
            name: user.name
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// Check whether a user is logged in.
app.get("/api/me", (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({
            message: "You are not logged in."
        });
    }

    const users = getUsers();
    const user = users.find(item => item.id === req.session.userId);

    if (!user) {
        return res.status(401).json({
            message: "User account not found."
        });
    }

    res.json({
        name: user.name,
        email: user.email
    });
});

// Log out the current user.
app.post("/api/logout", (req, res) => {
    req.session.destroy(error => {
        if (error) {
            return res.status(500).json({
                message: "Could not log out."
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            message: "Logged out successfully."
        });
    });
});

// Start the website.
app.listen(PORT, () => {
    console.log(`Coziryde is running at http://localhost:${PORT}`);
});
