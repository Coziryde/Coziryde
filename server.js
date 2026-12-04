
const express = require("express");
const path = require("path");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const database = require("./database");

const app = express();
const PORT = 3000;

// Read form and JSON data.
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Manage user login sessions.
app.use(session({
    secret: process.env.SESSION_SECRET || "coziryde-local-development-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Make the website files available.
app.use(express.static(path.join(__dirname, "public")));

// Create a fresh session after successful authentication.
function startUserSession(req, userId) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => {
            if (error) {
                return reject(error);
            }

            req.session.userId = userId;

            req.session.save(error => {
                if (error) {
                    return reject(error);
                }

                resolve();
            });
        });
    });
}

// Register a new user.
app.post("/api/register", async (req, res) => {
    try {
        const name = typeof req.body.name === "string"
            ? req.body.name.trim()
            : "";

        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const password = typeof req.body.password === "string"
            ? req.body.password
            : "";

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "Please fill in all fields."
            });
        }

        if (name.length > 80 || email.length > 254) {
            return res.status(400).json({
                message: "Name or email is too long."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                message: "Please enter a valid email address."
            });
        }

        if (password.length < 8 || password.length > 72) {
            return res.status(400).json({
                message: "Password must be between 8 and 72 characters."
            });
        }

        const existingUser = await database.get(
            "SELECT id FROM users WHERE email = ?",
            [email]
        );

        if (existingUser) {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        // Hash the password before saving it.
        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = {
            id: crypto.randomUUID(),
            name: name,
            email: email,
            password: hashedPassword
        };

        await database.run(
            `INSERT INTO users (id, name, email, password)
             VALUES (?, ?, ?, ?)`,
            [
                newUser.id,
                newUser.name,
                newUser.email,
                newUser.password
            ]
        );

        await startUserSession(req, newUser.id);

        res.status(201).json({
            message: "Account created successfully!",
            name: newUser.name
        });

    } catch (error) {
        if (error.code === "SQLITE_CONSTRAINT") {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        console.error(error);

        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// Log in an existing user.
app.post("/api/login", async (req, res) => {
    try {
        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const password = typeof req.body.password === "string"
            ? req.body.password
            : "";

        if (!email || !password) {
            return res.status(400).json({
                message: "Please enter your email and password."
            });
        }

        const user = await database.get(
            "SELECT * FROM users WHERE email = ?",
            [email]
        );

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

        await startUserSession(req, user.id);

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

// Check the current user's login status.
app.get("/api/me", async (req, res) => {
    try {
        if (!req.session.userId) {
            return res.status(401).json({
                message: "You are not logged in."
            });
        }

        const user = await database.get(
            "SELECT name, email FROM users WHERE id = ?",
            [req.session.userId]
        );

        if (!user) {
            return res.status(401).json({
                message: "User account not found."
            });
        }

        res.json(user);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Could not load your profile."
        });
    }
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


// Make sure a user is logged in before using ride features.
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ message: "Please log in to continue." });
    }
    next();
}

// Publish a new ride.
app.post("/api/rides", requireLogin, async (req, res) => {
    try {
        const pickup = typeof req.body.pickup === "string" ? req.body.pickup.trim() : "";
        const destination = typeof req.body.destination === "string" ? req.body.destination.trim() : "";
        const travelDate = typeof req.body.travelDate === "string" ? req.body.travelDate : "";
        const travelTime = typeof req.body.travelTime === "string" ? req.body.travelTime : "";
        const seats = Number(req.body.seats);
        const price = Number(req.body.pricePerSeat || 0);
        const distance = req.body.distanceKm === null ? null : Number(req.body.distanceKm);
        const duration = req.body.durationMinutes === null ? null : Number(req.body.durationMinutes);
        const notes = typeof req.body.notes === "string" ? req.body.notes.trim().slice(0, 500) : "";

        if (!pickup || !destination || !travelDate || !travelTime) {
            return res.status(400).json({ message: "Please complete the route, date and time." });
        }
        if (pickup.length > 180 || destination.length > 180 || pickup.toLowerCase() === destination.toLowerCase()) {
            return res.status(400).json({ message: "Please enter two different valid locations." });
        }
        if (!Number.isInteger(seats) || seats < 1 || seats > 8) {
            return res.status(400).json({ message: "Seats must be between 1 and 8." });
        }
        if (!Number.isFinite(price) || price < 0 || price > 100000) {
            return res.status(400).json({ message: "Please enter a valid price per seat." });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(travelDate) || travelDate < new Date().toISOString().slice(0, 10)) {
            return res.status(400).json({ message: "Please choose today or a future date." });
        }

        const rideId = crypto.randomUUID();
        await database.run(
            `INSERT INTO rides
            (id, driver_id, pickup, destination, travel_date, travel_time,
             available_seats, total_seats, price_per_seat, distance_km,
             duration_minutes, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [rideId, req.session.userId, pickup, destination, travelDate, travelTime,
             seats, seats, price, Number.isFinite(distance) ? distance : null,
             Number.isFinite(duration) ? duration : null, notes]
        );

        res.status(201).json({ message: "Your ride has been published!", rideId });
    } catch (error) {
        console.error("Publish ride error:", error);
        res.status(500).json({ message: "Could not publish your ride." });
    }
});

// Search rides that still have available seats.
app.get("/api/rides", async (req, res) => {
    try {
        const pickup = typeof req.query.pickup === "string" ? req.query.pickup.trim() : "";
        const destination = typeof req.query.destination === "string" ? req.query.destination.trim() : "";
        const travelDate = typeof req.query.date === "string" ? req.query.date : "";

        let sql = `
            SELECT rides.id, rides.pickup, rides.destination, rides.travel_date,
                   rides.travel_time, rides.available_seats, rides.price_per_seat,
                   rides.distance_km, rides.duration_minutes, rides.notes,
                   users.name AS driver_name
            FROM rides
            JOIN users ON users.id = rides.driver_id
            WHERE rides.status = 'open' AND rides.available_seats > 0
        `;
        const values = [];

        if (pickup) {
            sql += " AND rides.pickup LIKE ?";
            values.push("%" + pickup + "%");
        }
        if (destination) {
            sql += " AND rides.destination LIKE ?";
            values.push("%" + destination + "%");
        }
        if (travelDate) {
            sql += " AND rides.travel_date = ?";
            values.push(travelDate);
        }

        sql += " ORDER BY rides.travel_date ASC, rides.travel_time ASC LIMIT 50";
        const rides = await database.all(sql, values);
        res.json(rides);
    } catch (error) {
        console.error("Search rides error:", error);
        res.status(500).json({ message: "Could not search rides." });
    }
});

// Match available rides with a passenger's requested journey.
app.get("/api/matches", async (req, res) => {
    try {
        const pickup = typeof req.query.pickup === "string" ? req.query.pickup.trim() : "";
        const destination = typeof req.query.destination === "string" ? req.query.destination.trim() : "";
        const travelDate = typeof req.query.date === "string" ? req.query.date : "";
        const seatsNeeded = req.query.seats === undefined ? 1 : Number(req.query.seats);

        if (!pickup || !destination) {
            return res.status(400).json({ message: "Enter both pickup and destination to find matches." });
        }
        if (pickup.length > 180 || destination.length > 180 || pickup.toLowerCase() === destination.toLowerCase()) {
            return res.status(400).json({ message: "Enter two different valid locations." });
        }
        if (!Number.isInteger(seatsNeeded) || seatsNeeded < 1 || seatsNeeded > 8) {
            return res.status(400).json({ message: "Choose between 1 and 8 seats." });
        }

        const rides = await database.all(
            `SELECT rides.id, rides.pickup, rides.destination, rides.travel_date,
                    rides.travel_time, rides.available_seats, rides.price_per_seat,
                    rides.distance_km, rides.duration_minutes, rides.notes,
                    users.name AS driver_name
             FROM rides
             JOIN users ON users.id = rides.driver_id
             WHERE rides.status = 'open' AND rides.available_seats >= ?
               AND rides.travel_date >= ?
             ORDER BY rides.travel_date ASC, rides.travel_time ASC
             LIMIT 200`,
            [seatsNeeded, travelDate || new Date().toISOString().slice(0, 10)]
        );

        function locationScore(requested, offered) {
            const first = requested.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
            const second = offered.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
            if (first === second) return 40;
            if (first.includes(second) || second.includes(first)) return 32;

            const firstWords = new Set(first.split(" ").filter(word => word.length > 2));
            const secondWords = new Set(second.split(" ").filter(word => word.length > 2));
            const commonWords = [...firstWords].filter(word => secondWords.has(word)).length;
            const totalWords = Math.max(firstWords.size, secondWords.size, 1);
            return Math.round((commonWords / totalWords) * 24);
        }

        const matches = rides.map(ride => {
            const pickupPoints = locationScore(pickup, ride.pickup);
            const destinationPoints = locationScore(destination, ride.destination);
            const datePoints = !travelDate || ride.travel_date === travelDate ? 15 : 0;
            const seatPoints = ride.available_seats >= seatsNeeded ? 5 : 0;
            const score = pickupPoints + destinationPoints + datePoints + seatPoints;
            const reasons = [];

            if (pickupPoints >= 32) reasons.push("Pickup matches");
            else if (pickupPoints > 0) reasons.push("Pickup is similar");
            if (destinationPoints >= 32) reasons.push("Destination matches");
            else if (destinationPoints > 0) reasons.push("Destination is similar");
            if (datePoints === 15) reasons.push("Date matches");
            if (seatPoints === 5) reasons.push("Enough seats");

            return {
                ...ride,
                match_score: score,
                match_reasons: reasons
            };
        }).filter(ride => ride.match_score >= 45)
          .sort((a, b) => b.match_score - a.match_score ||
              a.travel_date.localeCompare(b.travel_date) ||
              a.travel_time.localeCompare(b.travel_time));

        res.json(matches.slice(0, 50));
    } catch (error) {
        console.error("Matching engine error:", error);
        res.status(500).json({ message: "Could not find matching rides." });
    }
});

// Request seats on another driver's ride.
app.post("/api/rides/:rideId/requests", requireLogin, async (req, res) => {
    try {
        const ride = await database.get(
            "SELECT id, driver_id, available_seats, status FROM rides WHERE id = ?",
            [req.params.rideId]
        );

        if (!ride || ride.status !== "open") {
            return res.status(404).json({ message: "This ride is no longer available." });
        }
        if (ride.driver_id === req.session.userId) {
            return res.status(400).json({ message: "You cannot request your own ride." });
        }

        const seats = Number(req.body.seats || 1);
        const message = typeof req.body.message === "string" ? req.body.message.trim().slice(0, 300) : "";
        if (!Number.isInteger(seats) || seats < 1 || seats > ride.available_seats) {
            return res.status(400).json({ message: "Please choose a valid number of available seats." });
        }

        const existing = await database.get(
            "SELECT id FROM ride_requests WHERE ride_id = ? AND passenger_id = ?",
            [ride.id, req.session.userId]
        );
        if (existing) {
            return res.status(409).json({ message: "You have already requested this ride." });
        }

        await database.run(
            `INSERT INTO ride_requests (id, ride_id, passenger_id, seats_requested, message)
             VALUES (?, ?, ?, ?, ?)`,
            [crypto.randomUUID(), ride.id, req.session.userId, seats, message]
        );
        res.status(201).json({ message: "Your seat request has been sent to the driver." });
    } catch (error) {
        console.error("Request ride error:", error);
        res.status(500).json({ message: "Could not send your request." });
    }
});

// View rides published by the logged-in driver.
app.get("/api/my-rides", requireLogin, async (req, res) => {
    try {
        const rides = await database.all(
            `SELECT rides.*,
                (SELECT COUNT(*) FROM ride_requests
                 WHERE ride_requests.ride_id = rides.id) AS request_count
             FROM rides WHERE driver_id = ?
             ORDER BY travel_date DESC, travel_time DESC`,
            [req.session.userId]
        );
        res.json(rides);
    } catch (error) {
        console.error("My rides error:", error);
        res.status(500).json({ message: "Could not load your rides." });
    }
});

// View requests received for one of the logged-in driver's rides.
app.get("/api/rides/:rideId/requests", requireLogin, async (req, res) => {
    try {
        const ride = await database.get(
            "SELECT id FROM rides WHERE id = ? AND driver_id = ?",
            [req.params.rideId, req.session.userId]
        );
        if (!ride) {
            return res.status(404).json({ message: "Ride not found." });
        }

        const requests = await database.all(
            `SELECT ride_requests.id, ride_requests.seats_requested,
                    ride_requests.message, ride_requests.status,
                    ride_requests.created_at, users.name AS passenger_name,
                    users.email AS passenger_email
             FROM ride_requests
             JOIN users ON users.id = ride_requests.passenger_id
             WHERE ride_requests.ride_id = ?
             ORDER BY ride_requests.created_at DESC`,
            [ride.id]
        );
        res.json(requests);
    } catch (error) {
        console.error("Ride requests error:", error);
        res.status(500).json({ message: "Could not load requests." });
    }
});

// Driver accepts or rejects a passenger request.
app.patch("/api/ride-requests/:requestId", requireLogin, async (req, res) => {
    try {
        const action = req.body.action;
        if (!["accepted", "rejected"].includes(action)) {
            return res.status(400).json({ message: "Choose accept or reject." });
        }

        const request = await database.get(
            `SELECT ride_requests.*, rides.driver_id, rides.available_seats, rides.status AS ride_status
             FROM ride_requests JOIN rides ON rides.id = ride_requests.ride_id
             WHERE ride_requests.id = ?`,
            [req.params.requestId]
        );

        if (!request || request.driver_id !== req.session.userId) {
            return res.status(404).json({ message: "Request not found." });
        }
        if (request.status !== "pending") {
            return res.status(400).json({ message: "This request has already been handled." });
        }

        if (action === "accepted") {
            if (request.ride_status !== "open" || request.available_seats < request.seats_requested) {
                return res.status(400).json({ message: "There are not enough seats available." });
            }
            await database.run(
                "UPDATE rides SET available_seats = available_seats - ? WHERE id = ?",
                [request.seats_requested, request.ride_id]
            );
            await database.run(
                "UPDATE ride_requests SET status = 'accepted' WHERE id = ?",
                [request.id]
            );
            const updatedRide = await database.get(
                "SELECT available_seats FROM rides WHERE id = ?",
                [request.ride_id]
            );
            if (updatedRide.available_seats === 0) {
                await database.run("UPDATE rides SET status = 'full' WHERE id = ?", [request.ride_id]);
            }
        } else {
            await database.run(
                "UPDATE ride_requests SET status = 'rejected' WHERE id = ?",
                [request.id]
            );
        }

        res.json({ message: "Passenger request " + action + "." });
    } catch (error) {
        console.error("Update request error:", error);
        res.status(500).json({ message: "Could not update this request." });
    }
});

// View requests sent by the logged-in passenger.
app.get("/api/my-requests", requireLogin, async (req, res) => {
    try {
        const requests = await database.all(
            `SELECT ride_requests.id AS request_id, ride_requests.seats_requested,
                    ride_requests.status AS request_status, rides.pickup,
                    rides.destination, rides.travel_date, rides.travel_time,
                    rides.price_per_seat, users.name AS driver_name
             FROM ride_requests
             JOIN rides ON rides.id = ride_requests.ride_id
             JOIN users ON users.id = rides.driver_id
             WHERE ride_requests.passenger_id = ?
             ORDER BY ride_requests.created_at DESC`,
            [req.session.userId]
        );
        res.json(requests);
    } catch (error) {
        console.error("My requests error:", error);
        res.status(500).json({ message: "Could not load your requests." });
    }
});


// Initialize the database before starting the website.
database.initializeDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Coziryde is running at http://localhost:${PORT}`);
        });
    })
    .catch(error => {
        console.error("Database startup failed:", error);
        process.exit(1);
    });
