// Sunrise Survey Showdown - survey questions.
//
// Each set has 5 rounds. A round is a question plus its answers, listed from most
// popular to least popular, as [answer, points]. 5 to 8 answers per round works best.
// The points are the host's estimate of how a typical group would answer (not a
// real survey). Change them any time. Points in a round should add up to about 100.
//
// ROUND_MULTIPLIERS: round 1-3 count normal, round 4 counts double, round 5 triple.
const ROUND_MULTIPLIERS = [1, 1, 1, 2, 3];

const FEUD_SETS = {
    "set1": { "title": "Recovery & Treatment", "rounds": [
        { q: "Name something people bring with them to treatment.",
          a: [["Clothes", 32], ["Phone", 22], ["Toothbrush / toiletries", 18], ["Pictures of family", 12], ["Medications", 9], ["Book / journal", 7]] },
        { q: "Name a reason someone decides to get help.",
          a: [["Family", 30], ["Health", 24], ["Legal trouble", 16], ["Lost a job", 12], ["Hit rock bottom", 10], ["Tired of the cycle", 8]] },
        { q: "Name something people do in a group therapy session.",
          a: [["Share their story", 34], ["Listen", 22], ["Talk about feelings", 18], ["Sit in a circle", 10], ["Cry", 9], ["Take notes", 7]] },
        { q: "Name a healthy way to deal with a craving.",
          a: [["Call someone", 28], ["Exercise / go for a walk", 24], ["Drink water", 14], ["Go to a meeting", 12], ["Deep breathing", 10], ["Distract yourself", 7], ["Eat a snack", 5]] },
        { q: "Name something people look forward to after treatment.",
          a: [["Seeing family", 32], ["Sleeping in their own bed", 18], ["A good meal", 14], ["A new job", 12], ["A fresh start", 10], ["Freedom", 8], ["Pets", 6]] }
    ]},
    "set2": { "title": "Daily Life & Routine", "rounds": [
        { q: "Name something you do first thing in the morning.",
          a: [["Brush teeth", 28], ["Make coffee", 24], ["Check your phone", 18], ["Take a shower", 14], ["Make the bed", 9], ["Stretch", 7]] },
        { q: "Name a chore people dislike.",
          a: [["Dishes", 30], ["Laundry", 22], ["Cleaning the bathroom", 20], ["Taking out the trash", 12], ["Mopping / vacuuming", 10], ["Yard work", 6]] },
        { q: "Name something people do to relax.",
          a: [["Watch TV", 30], ["Listen to music", 22], ["Take a nap", 16], ["Read", 12], ["Take a bath", 10], ["Go outside", 10]] },
        { q: "Name something you need when you start a new job.",
          a: [["Resume", 28], ["ID", 22], ["Transportation", 16], ["Good attitude", 12], ["Work clothes", 10], ["Phone number", 8], ["References", 4]] },
        { q: "Name something people budget for every month.",
          a: [["Rent", 34], ["Food", 24], ["Phone", 12], ["Gas / transportation", 12], ["Bills / utilities", 10], ["Savings", 8]] }
    ]},
    "set3": { "title": "Feelings & Coping", "rounds": [
        { q: "Name a feeling people often have in the first week of recovery.",
          a: [["Anxious", 26], ["Tired", 22], ["Scared", 18], ["Hopeful", 12], ["Sad", 12], ["Angry", 10]] },
        { q: "Name something that makes people feel stressed.",
          a: [["Money", 30], ["Work", 22], ["Family", 20], ["Traffic", 10], ["Health", 10], ["Deadlines / school", 8]] },
        { q: "Name something people do when they are angry.",
          a: [["Yell", 30], ["Walk away", 20], ["Slam a door", 16], ["Cry", 12], ["Work out", 12], ["Go quiet", 10]] },
        { q: "Name someone you can talk to when you are struggling.",
          a: [["A friend", 26], ["Sponsor", 24], ["Counselor / therapist", 20], ["Family member", 14], ["Spouse / partner", 8], ["Pastor", 5], ["Hotline", 3]] },
        { q: "Name something that helps you fall asleep.",
          a: [["Warm shower / bath", 24], ["Turning off the TV or phone", 20], ["Music", 14], ["Reading", 14], ["Tea / warm milk", 10], ["White noise / fan", 10], ["Cozy blanket", 8]] }
    ]},
    "set4": { "title": "Just for Fun", "rounds": [
        { q: "Name a food people eat at a cookout.",
          a: [["Hamburgers", 30], ["Hot dogs", 28], ["Corn on the cob", 12], ["Potato salad", 12], ["Watermelon", 10], ["Baked beans", 8]] },
        { q: "Name a game people play on game night.",
          a: [["Monopoly", 26], ["Uno", 22], ["Cards", 18], ["Charades", 14], ["Scrabble", 10], ["Trivia", 6], ["Dominoes", 4]] },
        { q: "Name something you take to the beach.",
          a: [["Towel", 32], ["Sunscreen", 24], ["Sunglasses", 14], ["Umbrella", 10], ["Cooler", 10], ["Flip-flops", 10]] },
        { q: "Name a famous cartoon character.",
          a: [["Mickey Mouse", 28], ["Bugs Bunny", 22], ["SpongeBob", 20], ["Homer Simpson", 12], ["Scooby-Doo", 10], ["Tom & Jerry", 8]] },
        { q: "Name something people do on their birthday.",
          a: [["Eat cake", 34], ["Open presents", 24], ["Blow out candles", 16], ["Sing Happy Birthday", 12], ["Have a party", 8], ["Make a wish", 6]] }
    ]}
};

// ---------------------------------------------------------------
// FAST MONEY - the bonus round for the winning team.
// 5 quick questions per survey. Player 1 gets FAST_SECONDS[0] seconds, then Player 2 answers
// the same 5 questions in FAST_SECONDS[1] seconds (and may not repeat Player 1's answers).
// Together they need FAST_TARGET points to win the jackpot. Same format as the rounds above:
// [answer, points], most popular first. Points are the host's estimates.
// ---------------------------------------------------------------
const FAST_TARGET = 200;
const FAST_SECONDS = [20, 25];
const FAST_MONEY = {
    "set1": [
        { q: "Name something you would find in a common room.",
          a: [["TV", 34], ["Couch", 24], ["Tables / chairs", 14], ["Books", 10], ["Games / cards", 10], ["Coffee pot", 8]] },
        { q: "Name something people give up when they get sober.",
          a: [["Alcohol", 30], ["Drugs", 26], ["Bad friends", 16], ["Smoking", 10], ["Late nights", 10], ["Old habits", 8]] },
        { q: "Name a place people go for support.",
          a: [["A meeting", 32], ["Church", 20], ["Therapist's office", 18], ["Friend's house", 12], ["Support group", 10], ["Hospital", 8]] },
        { q: "Name something people do to stay busy and stay sober.",
          a: [["Exercise", 30], ["Work", 24], ["Hobbies", 16], ["Go to meetings", 14], ["Volunteer", 8], ["Cook", 8]] },
        { q: "Name something you say to thank someone who helped you.",
          a: [["Thank you", 44], ["I appreciate you", 18], ["You saved my life", 14], ["I owe you", 10], ["God bless you", 8], ["I love you", 6]] }
    ],
    "set2": [
        { q: "Name something people pack in a lunch.",
          a: [["Sandwich", 34], ["Chips", 22], ["Fruit", 16], ["A drink", 12], ["Cookies", 8], ["Snack bar", 8]] },
        { q: "Name a place you go to buy groceries.",
          a: [["Walmart", 30], ["Grocery store", 26], ["Aldi", 12], ["Costco", 12], ["Target", 10], ["Corner store", 10]] },
        { q: "Name a reason someone is late for work.",
          a: [["Traffic", 36], ["Overslept", 28], ["Car trouble", 16], ["Kids", 10], ["Bad weather", 6], ["Missed the bus", 4]] },
        { q: "Name something you do before leaving the house.",
          a: [["Lock the door", 30], ["Brush teeth", 22], ["Check phone / keys", 20], ["Get dressed", 14], ["Eat breakfast", 8], ["Look in the mirror", 6]] },
        { q: "Name a job that starts early in the morning.",
          a: [["Baker", 26], ["Farmer", 18], ["Nurse", 18], ["Truck driver", 14], ["Construction worker", 14], ["Teacher", 10]] }
    ],
    "set3": [
        { q: "Name a way to calm down.",
          a: [["Breathe", 34], ["Take a walk", 22], ["Count to ten", 14], ["Listen to music", 12], ["Pray", 10], ["Talk to someone", 8]] },
        { q: "Name something that makes people smile.",
          a: [["Kids", 26], ["Pets", 24], ["Good news", 14], ["A joke", 14], ["Friends", 12], ["Sunshine", 10]] },
        { q: "Name something people worry about.",
          a: [["Money", 36], ["Health", 22], ["Family", 16], ["Their job", 12], ["The future", 8], ["Safety", 6]] },
        { q: "Name something people write in a journal.",
          a: [["Feelings", 32], ["Goals", 22], ["What happened today", 18], ["Gratitude list", 14], ["Dreams", 8], ["Memories", 6]] },
        { q: "Name something that makes a good day even better.",
          a: [["Good food", 28], ["Sunshine", 22], ["Seeing friends", 18], ["A compliment", 14], ["Good news", 10], ["A nap", 8]] }
    ],
    "set4": [
        { q: "Name a popular pizza topping.",
          a: [["Pepperoni", 40], ["Cheese", 18], ["Sausage", 14], ["Mushrooms", 12], ["Peppers / onions", 8], ["Pineapple", 8]] },
        { q: "Name a holiday people celebrate.",
          a: [["Christmas", 38], ["Thanksgiving", 22], ["Halloween", 14], ["Fourth of July", 12], ["Easter", 8], ["New Year's", 6]] },
        { q: "Name a type of music people like.",
          a: [["Country", 26], ["Rock", 24], ["Hip-hop", 22], ["Pop", 14], ["R&B", 8], ["Jazz", 6]] },
        { q: "Name something people do at a campfire.",
          a: [["Roast marshmallows", 38], ["Tell ghost stories", 20], ["Sing songs", 14], ["Cook hot dogs", 12], ["Stay warm", 10], ["Play guitar", 6]] },
        { q: "Name an animal you see at the zoo.",
          a: [["Lion", 26], ["Elephant", 24], ["Monkey", 18], ["Giraffe", 14], ["Tiger", 10], ["Bear", 8]] }
    ]
};
