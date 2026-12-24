SELECT strftime('%w', created_at/1000,'unixepoch','+9 hours') AS dow, strftime('%H', created_at/1000,'unixepoch','+9 hours') AS hour, COUNT(*) AS n FROM challenge_rooms GROUP BY dow, hour
