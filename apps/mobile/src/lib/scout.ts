import type {
  RecommendationItem,
  RecommendationRequest,
  RecommendationResponse,
  ResolvedRequest,
} from "@outrn/contracts";
import type { Taste } from "./taste";
import { outingTip } from "./outing";
import { duration } from "./presentation";

type ScoutContext = {
  taste: Taste;
  query?: RecommendationRequest | ResolvedRequest;
  saved: readonly { id: string; name: string; category: string }[];
};

/** A row of similar activities should not lead with the same suggestion.
 * Prefer the next best match when a preceding card used this one. */
export function ideasForCard(
  item: RecommendationItem,
  response: RecommendationResponse,
  profile: Omit<ScoutContext, "query">,
): string[] {
  const context = { ...profile, query: response.request };
  const used = new Set<string>();
  for (const other of response.items) {
    if (other.id === item.id) break;
    const ideas = scoutIdeas(other, context);
    const first = ideas.find((idea) => !used.has(idea));
    if (first) used.add(first);
  }
  const ideas = scoutIdeas(item, context);
  const next = ideas.findIndex((idea) => !used.has(idea));
  if (next > 0) ideas.unshift(...ideas.splice(next, 1));
  return ideas;
}

const savedInterests: Record<string, string> = {
  cafe: "cafes",
  dessert: "cafes",
  restaurant: "food",
  market: "markets",
  gallery: "art",
  museum: "museums",
  library: "books",
  bookshop: "books",
  live_music: "live_music",
  theatre: "theatre",
  cinema: "film",
  arcade: "games",
  bowling: "games",
  park: "outdoors",
  garden: "outdoors",
  waterfront: "outdoors",
};

const moods: Record<string, string[]> = {
  relaxed: ["books", "cafes", "outdoors"],
  active: ["sports", "games"],
  culture: ["art", "museums", "film", "theatre", "live_music"],
  food: ["food", "cafes", "markets"],
};

// A workshop may be a one-off event in an unrelated venue. Match a named
// activity, never infer a class just because the building is an art studio.
function workshop(item: RecommendationItem) {
  if (item.kind === "venue") return item.subtype?.id;
  if (/\bcandle[- ]making\b/i.test(item.name)) return "candle_making";
  if (/\b(?:pottery|ceramics?) (?:painting|workshop|class|night)\b/i.test(item.name))
    return "pottery_painting";
  if (/\b(?:painting (?:workshop|class|night)|paint[- ]along)\b/i.test(item.name))
    return "art_cafe";
}

/**
 * Short, optional ways to enjoy this outing, computed from this device's current
 * taste (including learned changes since the search). Never make a saved place
 * a second stop: saves have no verified distance, inventory or opening hours.
 */
export function scoutIdeas(
  item: RecommendationItem,
  { taste, query, saved }: ScoutContext,
): string[] {
  const company = query?.company;
  const date = company === "date";
  const family = company === "family";
  const together = date || family || company === "friends";
  // Never suggest ordering a drink to a family or to anyone under the drinking age.
  const youngest = query?.youngestAge;
  const underage = family || (typeof youngest === "number" && youngest < 21);
  const mood = query?.mood;
  const minutes = item.timing.usefulMinutes;
  const weather = item.conditions.find((c) => c.kind === "weather")?.level;
  const rain = weather === "rain" || item.caveats.some((n) => n.code === "RAIN_LIKELY");
  const mild = !rain && weather !== "cold" && weather !== "hot";
  const otherSaves = saved.filter((s) => s.id !== item.placeId);
  const affinities = new Set(otherSaves.map((s) => savedInterests[s.category]));
  const moodInterests =
    mood && Object.prototype.hasOwnProperty.call(moods, mood) ? moods[mood] : [];
  const treat = otherSaves
    .find((s) => s.category === "dessert" || s.category === "cafe")
    ?.name.trim();
  const bakery =
    treat && treat.length <= 25 && !/[\r\n]/.test(treat) && !query?.diets?.length ? treat : null;
  // Vary equally fitting prompts between places without shuffling on re-render.
  const alternate = Array.from(item.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2 === 1;
  const likes = (id: string) => taste.weights[id] > 0 || (affinities.has(id) && !taste.weights[id]);

  // A skip vetoes even a mood or an earlier save. Positive nudges count
  // immediately, without waiting for the quick-pick "like" threshold.
  const options: { text: string; score: number }[] = [];
  function add(text: string, interests: string[] = [], priority = 0) {
    if (!text || text.length > 90) return;
    let best = 0;
    for (const interest of interests) {
      const weight = taste.weights[interest] ?? 0;
      if (weight < 0) return;
      const save = affinities.has(interest) ? 0.2 : 0;
      const match = moodInterests.includes(interest) ? 0.3 : 0;
      best = Math.max(best, weight + save + match);
    }
    options.push({ text, score: best + priority });
  }

  // A reading in a café is a reading. Don't borrow amenities or activities
  // from the host venue when the event itself is the recommendation.
  const event = item.kind === "event";
  const category = item.category.id;
  const subtype = item.subtype?.id;
  const venue = item.placeName.length <= 27 ? item.placeName : "this place";
  const patio = mild && item.features.some((f) => f.id === "outdoor_seating");
  const destination = item.reasons.find((r) => r.code === "DESTINATION")?.params.kind;
  const kind = event ? item.interests[0] : subtype;
  const craft = workshop(item);
  // A short editorial idea can fill a spare slot. Don't boost it using the
  // venue's interests, or truncate a longer note with timing or booking terms.
  const note = outingTip(item);
  if (note && mild && !item.interests.some((i) => taste.weights[i] < 0)) add(note, [], 0.01);

  if (craft === "candle_making") {
    add(
      together
        ? "Make scents inspired by the same memory. See how close you get."
        : "Build a scent around a place you miss. Give it that place’s name.",
      ["art"],
    );
    add("Imagine a candle for your favorite book. What would the first page smell like?", [
      "books",
    ]);
    add("Design a label inspired by the scent of your favorite dessert.", ["cafes", "food"]);
  } else if (craft === "pottery_painting" || craft === "plaster_painting" || craft === "art_cafe") {
    const piece = craft === "pottery_painting" ? "pottery" : "piece";
    add(
      together
        ? `Choose a theme together. Keep your ${piece} a surprise until the end.`
        : `Give your ${piece} a tiny signature only you’ll notice.`,
      ["art"],
    );
    add(`Borrow the colors of your favorite book cover for your ${piece}.`, ["books"]);
    add(`Design your ${piece} around the colors of a favorite dessert.`, ["food", "cafes"]);
    add(
      together
        ? "Choose a secret motif and see who spots it first."
        : "Turn your initials into a pattern that repeats.",
      ["games"],
    );
  } else if (kind === "live_music" || (!event && category === "live_music")) {
    add(
      together
        ? "Each pick a song for the trip home based on the opening number."
        : "Build a three-song playlist around the sound you liked most.",
      ["live_music"],
    );
    add("Listen for one instrument. Follow it all the way through a song.", ["live_music"]);
    add("Imagine this set as a movie score. What happens in the opening scene?", ["film"]);
  } else if (kind === "comedy" || kind === "comedy_club" || kind === "comedy_bar") {
    add(
      together
        ? "After the show, see if the same joke got everyone laughing first."
        : "Save the setup that took the most unexpected turn.",
      ["comedy"],
    );
    add("Listen for a joke that comes back in a different disguise.", ["comedy"]);
  } else if (
    kind === "theatre" ||
    kind === "film" ||
    (!event && ["theatre", "cinema"].includes(category))
  ) {
    const movie = event ? kind === "film" : category === "cinema";
    add(
      together
        ? "On the way out, pitch each other a different ending."
        : "Pick a minor character. How would they tell the story?",
      ["books"],
    );
    add(
      movie
        ? "Freeze one frame in your head. That’s your new movie poster."
        : "Watch the lighting like it’s a character. When does the mood change?",
      ["art"],
      0.05,
    );
    add(
      together
        ? "Each pick a scene to turn into a song. Compare after the show."
        : "Pick a song for the last scene on your way home.",
      ["live_music"],
    );
  } else if (event) {
    if (kind === "books")
      add(
        together
          ? "Each bring one question you’d love to hear answered."
          : "Save a line you hear as a prompt for your next page.",
        ["books"],
      );
    if (kind === "art" || kind === "museums")
      add("Pick a detail from the event to sketch from memory afterward.", ["art"]);
    if (kind === "games")
      add(
        together
          ? "Come up with a team name inspired by the venue."
          : "Give yourself a game-night nickname based on the venue.",
        ["games"],
      );
    if (kind === "outdoors")
      add("Learn one new thing about the landscape to point out on your next visit.", ["outdoors"]);
    if (kind === "sports") add("Pick one moment you’d put in the highlight reel.", ["sports"]);
    if (kind === "food" || kind === "cafes")
      add("Find one flavor you’d love to try in your own kitchen.", [kind]);
    if (kind === "festivals" || kind === "markets")
      add("Look for the most local thing here. What gives it away?", [kind]);
    const title = item.name.length <= 32 ? item.name : "this event";
    add(
      together
        ? `Each pick one moment from ${title} to tell a friend about.`
        : `Write a six-word review of ${title} on your way home.`,
      ["books"],
    );
    add(`Design a poster for ${title} in your head. What gets top billing?`, ["art"]);
  } else if (kind === "zoo" || kind === "aquarium" || destination === "zoo") {
    add(
      together
        ? "Pick an animal each. Invent a job for it based on how it moves."
        : "Stay with one animal for a minute. What’s its routine?",
      ["outdoors"],
    );
    add("Choose an animal and sketch it with one continuous line.", ["art"]);
  } else if (category === "viewpoint" && kind === "public_art") {
    add(
      family
        ? "Let the youngest pick a shape in the artwork. Who can spot it nearby?"
        : date
          ? "Pick a detail for each other to find in the artwork. Give just one clue."
          : together
            ? "Each frame a different part of the artwork. Compare your photos."
            : "Frame just one detail, then the whole artwork. Which tells a better story?",
      ["art"],
      0.1,
    );
    add("Imagine this artwork on a book cover. What title would you put above it?", ["books"]);
    add("Pick a song for the artwork. Which detail made you think of it?", ["live_music"]);
  } else if (category === "viewpoint" && kind === "holiday_lights") {
    add(
      together
        ? "Pick a pattern in the lights. Give one clue and see who spots it."
        : "Frame a patch of lights so it looks like a constellation. Give it a name.",
      ["games"],
      0.1,
    );
    add("Try a close-up of one light, then fit the whole display in the frame.", ["art"]);
    add("Which song would you sync these lights to?", ["live_music"]);
  } else if (
    ["park", "garden", "viewpoint", "waterfront"].includes(category) ||
    ["park", "nature", "garden", "beach", "waterfront", "viewpoint"].includes(String(destination))
  ) {
    const place = destination ?? (kind === "beach" ? "beach" : category);
    const water = place === "waterfront" || place === "beach";
    const garden = place === "garden";
    const view = place === "viewpoint";
    const subject = water ? "the water" : garden ? "a leaf" : view ? "the horizon" : "a tree";
    const spot = water
      ? "by the water"
      : garden
        ? "in the garden"
        : view
          ? "with a view"
          : item.name.length <= 24
            ? `at ${item.name}`
            : "outdoors";
    if (item.reasons.some((r) => r.code === "SUNSET_WINDOW") && !rain)
      add(
        `Watch the last light on ${subject}. See which color fades first.`,
        ["outdoors", "art"],
        0.15,
      );
    if (mild && minutes >= 15) {
      const picnic = date ? "a picnic for two" : company === "alone" ? "a solo picnic" : "a picnic";
      if (bakery && (!query?.budget || query.budget.kind === "any"))
        add(`Got a treat from ${bakery}? Make it ${picnic} ${spot}.`, ["cafes", "food"], 0.05);
      add(
        date
          ? `Pack two forks and split your favorite dessert ${spot}.`
          : together
            ? "Each bring a different dessert for a picnic taste test."
            : `Take your favorite dessert on ${picnic} ${spot}.`,
        ["cafes", "food"],
      );
      add(
        date
          ? `Bring a book each. Swap first pages ${spot}.`
          : together
            ? `Pitch your favorite book in a single sentence ${spot}.`
            : `Bring your book. Read ${minutes >= 30 ? "a chapter" : "a page"} ${spot}.`,
        ["books"],
      );
      if (likes("books") && likes("art"))
        add(`Frame a new cover for your favorite book in a photo ${spot}.`, ["books", "art"], 0.05);
      if (minutes >= 30 && likes("books") && (taste.weights.sports ?? 0) >= 0)
        add(
          together
            ? "Take turns reading a favorite passage out loud."
            : "Start with a ten-minute stroll. Spend the next twenty reading.",
          ["books"],
          -0.05,
        );
    }
    if (rain) add("If the rain lets up, look for a whole sky in one puddle.", ["art"], 0.4);
    add(
      date
        ? `Take a portrait of each other with ${subject} in the frame.`
        : together
          ? `Same subject, different angles. Compare your photos of ${subject}.`
          : alternate
            ? `Frame ${subject} twice. What changes when you leave out the sky?`
            : `Follow the light. Photograph ${subject} from three angles.`,
      ["art"],
    );
    if (family)
      add("Let the youngest pick a color. Who can spot it in nature first?", ["games"], 0.15);
    else if (likes("games"))
      add(
        together
          ? "Play nature bingo. First to spot a feather, a pinecone and a bird wins."
          : "Try a tiny scavenger hunt. Find a spiral, a star and a heart in nature.",
        ["games"],
      );
    if (mild && minutes >= 10 && !view)
      add("Try a five-minute out-and-back walk. Spot one new detail on the return.", ["sports"]);
    add(
      water
        ? "Watch the ripples until you can tell which way the wind is blowing."
        : view
          ? "Start at the horizon. Trace a route all the way back to your feet."
          : garden
            ? "Find three different leaf shapes without picking a thing."
            : alternate
              ? "Pause for a minute. How many different birds can you hear?"
              : "Look up for a minute. Count how many shades of green you can find.",
      ["outdoors"],
      0.05,
    );
    add("Pick a song that fits the view. Play it on the way home.", ["live_music"]);
  } else if (category === "gallery" || category === "museum" || category === "arts_centre") {
    const object = category === "museum" ? "object" : "piece";
    add(
      together
        ? `Choose a favorite ${object} each. Invent a story that connects them.`
        : `Pick one ${object}. Write the opening line of its story.`,
      ["books"],
    );
    add("Find a color palette you’d put on a birthday cake.", ["cafes", "food"]);
    add(
      date
        ? "Pick a piece for each other’s home. Reveal your picks outside."
        : together
          ? "Find a detail you bet nobody else spotted. Compare notes outside."
          : alternate
            ? "Give your favorite piece a new title before you read the label."
            : "Find a composition you could recreate on the way home.",
      ["art"],
      0.05,
    );
    add(`Pick one ${object} and guess its age before checking the label.`, ["museums", "games"]);
    add("Give your favorite piece a soundtrack. What’s the first song?", ["live_music"]);
  } else if (category === "bookshop" || category === "library") {
    add(
      together
        ? "Find each other a book using only its opening line."
        : "Read three opening lines. Keep going with the one you can’t shake.",
      ["books"],
    );
    add("Pick a cover you’d frame. Now guess the plot from the artwork.", ["art"]);
    add("Find a title that would make a great song.", ["live_music"]);
  } else if (category === "market") {
    add(
      together
        ? "Each find an ingredient for the same imaginary dinner."
        : "Pick a color and plan a meal around ingredients in that shade.",
      ["food"],
    );
    add("Look for something handmade. Ask how long it took to make.", ["art", "markets"]);
  } else if (["restaurant", "cafe", "dessert"].includes(category)) {
    const takeaway = item.timing.visit.style === "takeout" || query?.visitStyle === "takeout";
    const cafe = category === "cafe";
    const sweet = category === "dessert";
    const counter = item.timing.visit.style === "counter" || kind === "counter_service";
    if (category === "restaurant") {
      // The guide may quote a delivery menu. Don't present it as the walk-in
      // price, or pull an order out of a note with dietary or budget terms.
      if (query?.diets?.length)
        add("Check the ingredients and how the kitchen prepares your dish before ordering.", ["food"], 0.2);
      else if ((counter || takeaway) && minutes <= 30)
        add(`About ${duration(minutes)} here. Ask which orders can be ready in time.`, ["food"], 0.2);
      else if (counter && /\bon (?:Uber Eats|DoorDash|Grubhub|Postmates)\b/i.test(note ?? ""))
        add("Delivery prices can differ. Ask for the counter total with tax before you order.", ["food"], 0.15);
      else if (query?.budget && query.budget.kind !== "any")
        add("Check which sides cost extra and ask for the total before ordering.", ["food"], 0.1);
    }
    const cuisine = (item.cuisines.find((c) => query?.cuisines?.includes(c.id)) ?? item.cuisines[0])
      ?.label;
    if (cuisine)
      add(
        together
          ? `${cuisine} on the menu? Guess each other’s picks before ordering.`
          : alternate
            ? `${cuisine} on the menu? Ask what the regulars keep coming back for.`
            : `${cuisine} on the menu? Look for a local twist on a familiar favorite.`,
        ["food"],
        0.05,
      );
    if (takeaway) {
      add(
        together
          ? "Make a takeout playlist. Everyone gets to pick one song."
          : "Pick an album to start when you open the takeout bag.",
        ["live_music"],
      );
      add("Unpack your order onto your nicest plate. Give it a menu name.", ["art"]);
    } else {
      if (patio)
        add(
          together
            ? "Ask for a table outside. Take turns guessing where passersby are headed."
            : "Ask for a seat outside and leave your phone in your pocket.",
          ["outdoors"],
          0.05,
        );
      if (cafe || sweet) {
        const order = cafe ? "coffee" : "dessert";
        add(
          together
            ? `Swap book recommendations over ${order}. No spoilers.`
            : `Bring a book. Read the first page of something new over ${order}.`,
          ["books"],
        );
        add(
          together
            ? `One ${order}, three angles. Pick the best cover shot.`
            : `Make a still life with your ${order} and its shadow.`,
          ["art"],
        );
        if (bakery)
          add(`What would you pair here with a treat from ${bakery}?`, ["cafes", "food"], 0.1);
        add(
          together
            ? `Each invent a name for someone else’s ${order}.`
            : `Try a different take on your usual ${order}.`,
          ["cafes"],
          0.05,
        );
      } else if (counter) {
        add(
          together
            ? "Ask which orders take longest so everyone’s food can come out together."
            : "Ask what’s freshly made now and what’s worth waiting for.",
          ["food"],
        );
        add("Ask what the regulars order that’s easy to miss on the menu.", ["food"]);
      } else {
        add(
          together
            ? "Before ordering to share, ask how many people each dish serves."
            : "Ask which dish the kitchen makes best and how long it takes.",
          ["food"],
        );
        add(`Sketch a new logo for ${venue} inspired by your plate.`, ["art"]);
        if (likes("cafes"))
          add("Dream up a dessert that echoes one flavor in your main dish.", ["cafes", "food"]);
        add("Choose a dish for a favorite fictional character. Why that one?", ["books", "film"]);
      }
    }
  } else if (kind === "billiards") {
    // A billiards tag alone says nothing about other games at this venue.
    if (/\bswitch to darts\b/i.test(note ?? ""))
      add("Ask how to get the next pool table. See if a dartboard is open while you wait.", ["games"], 0.1);
    add(
      company === "alone"
        ? "Ask about joining a game before paying for a whole table on your own."
        : together
          ? "Play call-pocket pool. Before each shot, name the ball and the pocket."
          : "Ask if tables cost less by the game or by the hour for the time you have.",
      ["games"],
    );
    add("Try a stop shot. Sink a ball straight on and leave the cue ball in its place.", ["games"]);
  } else if (kind === "pickleball" || kind === "badminton") {
    add(
      together
        ? "Warm up with a rally to ten before you start keeping score."
        : "Ask whether there’s a drop-in game for your skill level before booking a court.",
      ["games"],
    );
    add(`Pick a walk-on song for your next ${kind} match.`, ["live_music"]);
  } else if (
    ["ice_rink", "ice_skating", "roller_skating", "climbing", "bouldering"].includes(kind ?? "")
  ) {
    const skating = kind !== "climbing" && kind !== "bouldering";
    add(
      skating
        ? "Imagine a soundtrack for your first lap around the rink."
        : "Trace a route with your eyes. Which move looks like the puzzle?",
      ["sports"],
    );
    add(
      together
        ? "Each pick a small win to celebrate before you head home."
        : "Choose one thing you’d love to do better on your next visit.",
      ["games"],
    );
  } else if (kind === "golf_simulator") {
    add(
      together
        ? "Ask how many can share a bay and whether the hourly rate includes clubs."
        : "Check the bay minimum and club rental cost before booking a solo session.",
      ["sports"],
      0.15,
    );
    add(
      together
        ? "Try closest to the pin. Give everyone three swings on the same hole."
        : "Hit five shots with the same club and compare how far each one carries.",
      ["games"],
    );
  } else if (kind === "karaoke" || kind === "karaoke_box") {
    if (kind === "karaoke")
      add("Ask when signups close and whether there’s a cover before heading over.", ["live_music"], 0.15);
    add(
      together
        ? "Pick each other a song from the year you met."
        : "Sing the first song you ever knew by heart.",
      ["live_music"],
    );
    add("Try a song from a movie you could quote from memory.", ["film"]);
  } else if (kind === "miniature_golf") {
    add(
      together
        ? "Keep a second scorecard for the most improbable putt."
        : "Guess your score before each hole. See how close you get.",
      ["games"],
    );
    add("Pick the trickiest hole and give it a new name.", ["sports"]);
  } else if (kind === "escape_game" || kind === "escape_room") {
    add(
      together
        ? "Choose a clue keeper and a timekeeper before you start."
        : "Give the escape room a new title when you finish.",
      ["games"],
    );
    add("Afterward, turn the trickiest clue into a plot twist for a mystery.", ["books"]);
  } else if (category === "bowling" || kind === "bowling_bar") {
    // Use the high end of an estimated queue as a what-if, never a live
    // lane count. usefulMinutes already excludes travel and admission.
    const wait = item.conditions.find((c) => c.kind === "wait")?.minutes?.max;
    const play = item.timing.visit.typicalMinutes;
    if (wait && play > 0) {
      const total = wait + play;
      add(
        total > minutes || item.caveats.some((c) => c.code === "WAIT_MAY_NOT_FIT")
          ? `A ${duration(wait)} wait could cut into your bowling time. Check lanes first.`
          : `If you wait ${duration(wait)} for a lane, allow about ${duration(total)} here for ${duration(play)} of bowling.`,
        ["games"],
        0.2,
      );
    }
    add(
      together
        ? "Keep a separate tally for spares. See who can rescue the most frames."
        : "Aim at the arrows on the lane. Try to hit the same one three throws in a row.",
      ["games"],
    );
    add("Ask if shoes are included when comparing prices by the game and by the hour.", ["games"]);
  } else if (category === "arcade" || kind === "arcade_bar") {
    add("Find a game with a soundtrack you’d put on a playlist.", ["live_music"]);
    add(
      together
        ? "Try to beat your combined score instead of competing."
        : "Set a personal target for the first round.",
      ["games"],
    );
  } else if (category === "bar" || category === "nightclub") {
    if (item.caveats.some((c) => c.code === "ADMISSION_UNKNOWN"))
      add("Check the door policy and cover charge before making the trip.", ["nightlife"], 0.2);
    else if (kind === "cocktail_bar" && !underage)
      add(
        date
          ? "Ask about two seats at the bar if there’s a wait for a table."
          : "Name a flavor you like and a price range. Ask for a house pick that fits both.",
        ["drinks"],
        0.1,
      );
    if (patio)
      add(
        together
          ? "Ask to sit outside. Pick a soundtrack for the street together."
          : "Ask to sit outside. Take a minute to listen to the street.",
        ["outdoors"],
        0.05,
      );
    add(
      together
        ? `Pick a theme song each for ${venue}. Compare your choices.`
        : `Start a three-song playlist for ${venue}. What’s track one?`,
      ["live_music"],
    );
    add(
      together
        ? "Decide which movie character would make this their regular spot."
        : `Imagine a film set at ${venue}. What’s the first shot?`,
      ["film"],
    );
    add(`Borrow one detail from the décor for a new sign for ${venue}.`, ["art"]);
    if (likes("books")) add(`Start a mystery set at ${venue}. What’s the first clue?`, ["books"]);
    if (likes("food") || likes("cafes"))
      add(`Invent a signature snack for ${venue}. Sweet or savory?`, ["food", "cafes"]);
    if (likes("games") && together)
      add("Each pick a detail in the room. Give three clues and see who guesses first.", ["games"]);
  } else if (item.name && item.name.length <= 36) {
    add(
      together
        ? `Each choose a detail for a postcard of ${item.name}.`
        : `Sketch a postcard of ${item.name} from memory.`,
      ["art"],
    );
    add(`Write the opening line of a story set at ${item.name}.`, ["books"]);
    add(`Pick a theme song for ${item.name} on the way home.`, ["live_music"]);
  }

  const unique = new Set(options.sort((a, b) => b.score - a.score).map((o) => o.text));
  return [...unique].slice(0, 3);
}
