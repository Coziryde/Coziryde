
// Get the elements from the page.
const pickupInput = document.getElementById("pickup");
const destinationInput = document.getElementById("destination");
const findRouteBtn = document.getElementById("findRouteBtn");
const routeMessage = document.getElementById("routeMessage");

const distanceText = document.getElementById("distance");
const durationText = document.getElementById("duration");

// Start the map with a view of India.
const map = L.map("map").setView([22.5, 79], 5);

// Add the OpenStreetMap layer.
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19
}).addTo(map);

// These variables will store the map markers and route.
let pickupMarker = null;
let destinationMarker = null;
let routeLine = null;


// Find a place using its name or address.
async function findLocation(placeName) {
    const searchUrl =
        "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" +
        encodeURIComponent(placeName);

    const response = await fetch(searchUrl);

    if (!response.ok) {
        throw new Error("Location search is currently unavailable.");
    }

    const places = await response.json();

    if (places.length === 0) {
        throw new Error("We couldn't find: " + placeName);
    }

    return {
        latitude: Number(places[0].lat),
        longitude: Number(places[0].lon),
        displayName: places[0].display_name
    };
}


// Show the starting point and destination on the map.
function showMarkers(pickup, destination) {

    // Remove old markers before adding new ones.
    if (pickupMarker) {
        map.removeLayer(pickupMarker);
    }

    if (destinationMarker) {
        map.removeLayer(destinationMarker);
    }

    if (routeLine) {
        map.removeLayer(routeLine);
        routeLine = null;
    }

    pickupMarker = L.marker([
        pickup.latitude,
        pickup.longitude
    ]).addTo(map);

    pickupMarker.bindPopup("Starting point: " + pickup.displayName);

    destinationMarker = L.marker([
        destination.latitude,
        destination.longitude
    ]).addTo(map);

    destinationMarker.bindPopup("Destination: " + destination.displayName);
}


// Get the driving route between two locations.
async function getRoute(pickup, destination) {

    const routeUrl =
        "https://router.project-osrm.org/route/v1/driving/" +
        pickup.longitude + "," + pickup.latitude + ";" +
        destination.longitude + "," + destination.latitude +
        "?overview=full&geometries=geojson";

    const response = await fetch(routeUrl);

    if (!response.ok) {
        throw new Error("Could not calculate the route.");
    }

    const routeData = await response.json();

    if (
        routeData.code !== "Ok" ||
        !routeData.routes ||
        routeData.routes.length === 0
    ) {
        throw new Error("No driving route was found.");
    }

    return routeData.routes[0];
}


// Draw the route and adjust the map to show the complete journey.
function drawRoute(route) {

    const routeCoordinates = route.geometry.coordinates.map(function(point) {
        return [point[1], point[0]];
    });

    routeLine = L.polyline(routeCoordinates, {
        color: "#e99c78",
        weight: 6,
        opacity: 0.85
    }).addTo(map);

    map.fitBounds(routeLine.getBounds(), {
        padding: [35, 35]
    });
}


// Convert the distance into kilometres.
function showDistance(distanceInMeters) {
    const distanceInKm = distanceInMeters / 1000;
    return distanceInKm.toFixed(1) + " km";
}


// Convert the travel time into hours and minutes.
function showDuration(durationInSeconds) {

    const totalMinutes = Math.round(durationInSeconds / 60);

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) {
        return minutes + " minutes";
    }

    if (minutes === 0) {
        return hours + (hours === 1 ? " hour" : " hours");
    }

    return hours + " hr " + minutes + " min";
}


// Run when the user clicks the route button.
findRouteBtn.addEventListener("click", async function() {

    const pickupPlace = pickupInput.value.trim();
    const destinationPlace = destinationInput.value.trim();

    // Check that both locations are entered.
    if (!pickupPlace || !destinationPlace) {
        routeMessage.textContent =
            "Please enter both your starting point and destination.";
        return;
    }

    findRouteBtn.disabled = true;
    findRouteBtn.textContent = "Finding your route...";

    routeMessage.textContent = "Searching for your locations...";

    distanceText.textContent = "-- km";
    durationText.textContent = "--";

    try {

        // Search for the starting point first.
        const pickup = await findLocation(pickupPlace);

        // Wait briefly before the next public geocoding request.
        await new Promise(function(resolve) {
            setTimeout(resolve, 1100);
        });

        // Search for the destination.
        const destination = await findLocation(destinationPlace);

        // Display both locations on the map.
        showMarkers(pickup, destination);

        // Calculate the driving route.
        routeMessage.textContent = "Calculating your journey...";

        const route = await getRoute(pickup, destination);

        // Draw the route on the map.
        drawRoute(route);

        // Display the journey details.
        distanceText.textContent = showDistance(route.distance);
        durationText.textContent = showDuration(route.duration);

        routeMessage.textContent =
            "Your route is ready! Check the map and journey details above.";

    } catch (error) {

        routeMessage.textContent = error.message;

    } finally {

        findRouteBtn.disabled = false;

        if (window.location.pathname.endsWith("offer-ride.html")) {
            findRouteBtn.textContent = "Preview my route";
        } else {
            findRouteBtn.textContent = "Show my route";
        }
    }
});
