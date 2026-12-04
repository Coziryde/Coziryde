// Coziryde ride publishing, searching and seat-request actions.

const apiRequest = async function(url, options = {}) {
    const response = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...options
    });

    const result = await response.json();
    if (!response.ok) {
        throw new Error(result.message || "Something went wrong.");
    }
    return result;
};

const today = new Date().toISOString().slice(0, 10);
const travelDateInput = document.getElementById("travelDate");
const searchDateInput = document.getElementById("searchDate");

if (travelDateInput) travelDateInput.min = today;
if (searchDateInput) searchDateInput.min = today;

function makeRideCard(ride, type) {
    const card = document.createElement("article");
    card.className = "ride-card";

    const heading = document.createElement("h3");
    heading.textContent = ride.pickup + " → " + ride.destination;
    card.appendChild(heading);

    if (type === "search" && Number.isFinite(Number(ride.match_score))) {
        const match = document.createElement("p");
        match.className = "match-score";
        match.textContent = "Match score: " + ride.match_score + "%";
        card.appendChild(match);

        if (Array.isArray(ride.match_reasons) && ride.match_reasons.length) {
            const reasons = document.createElement("p");
            reasons.textContent = "Why this matches: " + ride.match_reasons.join(" • ");
            card.appendChild(reasons);
        }
    }

    const details = [
        "Driver: " + (ride.driver_name || "You"),
        "Date: " + ride.travel_date,
        "Departure: " + ride.travel_time,
        "Seats available: " + ride.available_seats,
        "Price per seat: ₹" + Number(ride.price_per_seat || 0).toFixed(0)
    ];

    if (ride.distance_km) details.push("Approx. distance: " + Number(ride.distance_km).toFixed(1) + " km");
    if (ride.notes) details.push("Note: " + ride.notes);

    details.forEach(function(detail) {
        const paragraph = document.createElement("p");
        paragraph.textContent = detail;
        card.appendChild(paragraph);
    });

    const actions = document.createElement("div");
    actions.className = "ride-card-actions";

    if (type === "search") {
        const requestButton = document.createElement("button");
        requestButton.textContent = "Request a seat";
        requestButton.addEventListener("click", async function() {
            const seats = Number(prompt("How many seats do you need?", "1"));
            if (!Number.isInteger(seats) || seats < 1) return;

            const message = prompt("Add a short message for the driver (optional):", "") || "";
            requestButton.disabled = true;
            try {
                const result = await apiRequest("/api/rides/" + encodeURIComponent(ride.id) + "/requests", {
                    method: "POST",
                    body: JSON.stringify({ seats: seats, message: message })
                });
                alert(result.message);
                loadMyRequests();
            } catch (error) {
                alert(error.message);
            } finally {
                requestButton.disabled = false;
            }
        });
        actions.appendChild(requestButton);
    }

    if (type === "mine") {
        const requestsButton = document.createElement("button");
        requestsButton.className = "secondary-action";
        requestsButton.textContent = "View passenger requests";
        requestsButton.addEventListener("click", function() {
            loadRideRequests(ride.id, card);
        });
        actions.appendChild(requestsButton);
    }

    card.appendChild(actions);
    return card;
}

// Publish a ride using the route entered in the map section.
const offerRideForm = document.getElementById("offerRideForm");
if (offerRideForm) {
    offerRideForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const pickup = document.getElementById("pickup").value.trim();
        const destination = document.getElementById("destination").value.trim();
        const routeMessage = document.getElementById("routeMessage").textContent;
        const publishMessage = document.getElementById("publishMessage");
        const publishButton = document.getElementById("publishRideBtn");

        if (!pickup || !destination) {
            publishMessage.textContent = "Enter your starting point and destination first.";
            return;
        }
        if (!routeMessage.toLowerCase().includes("route is ready")) {
            publishMessage.textContent = "Please preview your route on the map before publishing.";
            return;
        }

        const distanceText = document.getElementById("distance").textContent;
        const distanceKm = Number.parseFloat(distanceText);

        const rideDetails = {
            pickup: pickup,
            destination: destination,
            travelDate: document.getElementById("travelDate").value,
            travelTime: document.getElementById("travelTime").value,
            seats: Number(document.getElementById("seats").value),
            pricePerSeat: Number(document.getElementById("pricePerSeat").value),
            distanceKm: Number.isFinite(distanceKm) ? distanceKm : null,
            durationMinutes: null,
            notes: document.getElementById("rideNotes").value
        };

        publishButton.disabled = true;
        publishMessage.textContent = "Publishing your ride...";

        try {
            const result = await apiRequest("/api/rides", {
                method: "POST",
                body: JSON.stringify(rideDetails)
            });
            publishMessage.textContent = result.message;
            offerRideForm.reset();
            travelDateInput.min = today;
            document.getElementById("seats").value = 3;
            document.getElementById("pricePerSeat").value = 0;
            loadMyRides();
        } catch (error) {
            publishMessage.textContent = error.message;
        } finally {
            publishButton.disabled = false;
        }
    });

    loadMyRides();
}

// Search published rides.
const searchRidesButton = document.getElementById("searchRidesBtn");
if (searchRidesButton) {
    searchRidesButton.addEventListener("click", searchRides);
}

async function searchRides() {
    const results = document.getElementById("rideResults");
    const message = document.getElementById("searchMessage");
    const query = new URLSearchParams();

    const pickup = document.getElementById("searchPickup").value.trim();
    const destination = document.getElementById("searchDestination").value.trim();
    const date = document.getElementById("searchDate").value;
    const seats = Number(document.getElementById("searchSeats").value || 1);

    if (!pickup || !destination) {
        message.textContent = "Please enter both your starting point and destination.";
        return;
    }
    if (!Number.isInteger(seats) || seats < 1 || seats > 8) {
        message.textContent = "Please choose between 1 and 8 seats.";
        return;
    }

    query.set("pickup", pickup);
    query.set("destination", destination);
    if (date) query.set("date", date);
    query.set("seats", String(seats));

    message.textContent = "Finding and ranking your best ride matches...";
    results.replaceChildren();

    try {
        const rides = await apiRequest("/api/matches?" + query.toString());
        if (rides.length === 0) {
            message.textContent = "No close matches found. Try a nearby location, another date or fewer seats.";
            return;
        }

        message.textContent = rides.length + " matching ride(s) found. Best matches are shown first.";
        rides.forEach(function(ride) {
            results.appendChild(makeRideCard(ride, "search"));
        });
    } catch (error) {
        message.textContent = error.message;
    }
}

// Load rides published by the current driver.
async function loadMyRides() {
    const container = document.getElementById("myRides");
    if (!container) return;

    container.replaceChildren();
    try {
        const rides = await apiRequest("/api/my-rides");
        if (rides.length === 0) {
            container.textContent = "You have not published any rides yet.";
            return;
        }
        rides.forEach(function(ride) {
            const card = makeRideCard(ride, "mine");
            const status = document.createElement("p");
            status.textContent = "Ride status: " + ride.status + " | Requests received: " + ride.request_count;
            card.appendChild(status);
            container.appendChild(card);
        });
    } catch (error) {
        container.textContent = error.message;
    }
}

// Show passenger requests and let the driver accept or reject them.
async function loadRideRequests(rideId, rideCard) {
    let requestArea = rideCard.querySelector(".request-list");
    if (!requestArea) {
        requestArea = document.createElement("div");
        requestArea.className = "request-list";
        rideCard.appendChild(requestArea);
    }
    requestArea.textContent = "Loading passenger requests...";

    try {
        const requests = await apiRequest("/api/rides/" + encodeURIComponent(rideId) + "/requests");
        requestArea.replaceChildren();

        if (requests.length === 0) {
            requestArea.textContent = "No passenger requests yet.";
            return;
        }

        requests.forEach(function(request) {
            const item = document.createElement("div");
            item.className = "ride-card";
            const info = document.createElement("p");
            info.textContent = request.passenger_name + " (" + request.passenger_email + ") requested " +
                request.seats_requested + " seat(s). Status: " + request.status +
                (request.message ? " Message: " + request.message : "");
            item.appendChild(info);

            if (request.status === "pending") {
                ["accepted", "rejected"].forEach(function(action) {
                    const button = document.createElement("button");
                    button.textContent = action === "accepted" ? "Accept" : "Reject";
                    if (action === "rejected") button.className = "danger-action";
                    button.addEventListener("click", async function() {
                        button.disabled = true;
                        try {
                            const result = await apiRequest("/api/ride-requests/" + encodeURIComponent(request.id), {
                                method: "PATCH",
                                body: JSON.stringify({ action: action })
                            });
                            alert(result.message);
                            loadMyRides();
                            loadRideRequests(rideId, rideCard);
                        } catch (error) {
                            alert(error.message);
                            button.disabled = false;
                        }
                    });
                    item.appendChild(button);
                });
            }
            requestArea.appendChild(item);
        });
    } catch (error) {
        requestArea.textContent = error.message;
    }
}

// Show seat requests sent by the current passenger.
async function loadMyRequests() {
    const container = document.getElementById("myRequests");
    if (!container) return;

    container.replaceChildren();
    try {
        const requests = await apiRequest("/api/my-requests");
        if (requests.length === 0) {
            container.textContent = "You have not requested any rides yet.";
            return;
        }

        requests.forEach(function(request) {
            const card = document.createElement("article");
            card.className = "ride-card";
            const heading = document.createElement("h3");
            heading.textContent = request.pickup + " → " + request.destination;
            card.appendChild(heading);

            const detail = document.createElement("p");
            detail.textContent = "Driver: " + request.driver_name + " | " + request.travel_date +
                " at " + request.travel_time + " | Seats: " + request.seats_requested +
                " | Request status: " + request.request_status;
            card.appendChild(detail);
            container.appendChild(card);
        });
    } catch (error) {
        container.textContent = error.message;
    }
}

loadMyRequests();
