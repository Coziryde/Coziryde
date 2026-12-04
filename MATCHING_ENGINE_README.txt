COZIRYDE v1.6.0 - MATCHING ENGINE

WHAT IS NEW
- Added GET /api/matches to rank available rides for a passenger route.
- Matches pickup and destination using exact, partial and shared-word location comparisons.
- Checks travel date and requested seat availability.
- Ranks stronger matches first and returns match reasons.
- Find a Ride page now asks for the number of seats and displays match scores.
- Existing ride publishing, requests, login and SQLite data remain in place.

MATCHING SCORE (MAXIMUM 100)
- Pickup location: up to 40 points.
- Destination: up to 40 points.
- Date: 15 points when the requested date matches (or no date filter is supplied).
- Seat availability: 5 points.
- Results below 45 points are not shown.

RUN
1. Extract this folder into your existing project, replacing the files included.
2. Keep your existing coziryde.db file. Do not delete it.
3. Run: npm install
4. Run: npm start
5. Open: http://localhost:3000/find-ride.html

TEST
1. Log in with a passenger account.
2. Search using pickup and destination names similar to a published ride.
3. Choose a date and seat count if needed.
4. Confirm that higher match scores appear first.
5. Try a different route and confirm that unrelated rides are not shown.
6. Request a seat from a matching ride and confirm the existing request flow still works.

NOTE
This is a basic text-based matching engine for a student project. It does not use GPS proximity, geocoding coordinates, traffic data or machine learning. Similar place names can produce approximate matches, so users should verify the route before requesting a seat.
