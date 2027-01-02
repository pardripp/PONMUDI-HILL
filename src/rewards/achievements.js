// The achievements board. Each one watches a counter in ctx.progress; rewards/index.js and the other systems feed the counters.
const a = (id, name, line, stat, goal, coins) => ({ id, name, line, stat, goal, coins });
export const ACHIEVEMENTS = [
  a('first', 'First climb', 'Reach Ponmudi once', 'finishes', 1, 100), a('ten', 'Regular on the route', 'Reach Ponmudi 10 times', 'finishes', 10, 400), a('fifty', 'Knows every stone', 'Reach Ponmudi 50 times', 'finishes', 50, 1500),
  a('clean22', 'Not a scratch', 'All 22 hairpins without a hit', 'perfect', 1, 500), a('clean5', 'Steady hands', '5 climbs without a hit', 'perfect', 5, 1500),
  a('pass100', 'Coming through', 'Overtake 100 vehicles', 'overtakes', 100, 200), a('pass1000', 'Owns the overtaking lane', 'Overtake 1,000 vehicles', 'overtakes', 1000, 1000), a('run6', 'Unstoppable', '6 overtakes in a row', 'bestStreak', 6, 250),
  a('close25', 'That was close', '10 near misses', 'closeCalls', 10, 200), a('close200', 'Nerves of steel', '60 near misses', 'closeCalls', 60, 800),
  a('pins500', 'Hairpin hunter', 'Pass 500 hairpins', 'pins', 500, 500), a('km100', 'Hundred up', 'Drive 100 km', 'km', 100, 400), a('km1000', 'Long-distance driver', 'Drive 1,000 km', 'km', 1000, 2000),
  a('fast120', 'In a hurry', 'Touch 120 km/h', 'topKmh', 120, 200), a('star3', 'Three stars', 'Win 3 stars in one ride', 'bestStars', 3, 300), a('stars12', 'Starry sky', 'Win 12 stars across your vehicles', 'starsTotal', 12, 600), a('stars33', 'Every star on the hill', '3 stars with all 11 vehicles', 'starsTotal', 33, 3000),
  a('veh4', 'Try them all', 'Finish with 4 different vehicles', 'vehiclesFinished', 4, 300), a('own1', 'New keys', 'Buy a vehicle', 'bought', 1, 100), a('own7', 'Full garage', 'Own all 7 garage vehicles', 'bought', 7, 2500),
  a('tuned', 'Mechanic', 'Fit 3 upgrades', 'upgrades', 3, 200), a('tuned12', 'Fully tuned', 'Fit 12 upgrades to one vehicle', 'mostUpgrades', 12, 1000),
  a('wild4', 'Nature walk', 'Meet 4 kinds of animal', 'wildKinds', 4, 200), a('wild8', 'Friend of the forest', 'Meet all 8 kinds of animal', 'wildKinds', 8, 800),
  a('daily1', 'Today is the day', 'Finish a daily challenge', 'dailies', 1, 100), a('daily20', 'Challenge accepted', 'Finish 20 daily challenges', 'dailies', 20, 1000), a('days7', 'Every day for a week', 'Collect the daily gift 7 days running', 'bestDays', 7, 500), a('days30', 'Part of the hill', 'Collect the daily gift 30 days running', 'bestDays', 30, 2000),
  a('level15', 'Master of 22 bends', 'Reach level 15', 'level', 15, 1500), a('wild500', 'The forest knows you', 'Meet animals 500 times', 'wildSeen', 500, 1000), a('ways', 'Jack of all roads', 'Finish a ride in every way to play', 'waysPlayed', 7, 600),
  a('weeks4', 'A good month', 'Finish all three missions in 4 different weeks', 'fullWeeks', 4, 800), a('tokens100', 'Festival basket', 'Collect 100 festival things on the road', 'tokens', 100, 600),
  a('rain5', 'Monsoon driver', 'Finish 5 rides in the monsoon season', 'fest:monsoon', 5, 400), a('feast', 'Festival traveller', 'Finish a ride during Onam, Vishu and Christmas', 'festKinds', 3, 800),
];
