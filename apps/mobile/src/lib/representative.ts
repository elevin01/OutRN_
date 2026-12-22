import type { ImageSourcePropType } from "react-native";
import type { RecommendationItem } from "@outrn/contracts";
import { distinctLeads, photoSubject, preferIllustration, type PhotoSubject } from "./photo-selection";
import { AERIAL_FIRST, safeHttpsUrl, type RepresentativePhoto } from "./photos";

/**
 * Representative photos: shown only when a place has no photo of its own or none of its own loads,
 * always labelled as representative photos or AI illustrations, with their credit. Bundled with the app
 * (never hotlinked). Sources and licenses: assets/photos/README.md. A restaurant's or a cafe's cuisine
 * comes first when there is a photo of it (a pizzeria, pizza); then its kind of place.
 */
type Representative = RepresentativePhoto<ImageSourcePropType>;

const unsplash = (source: ImageSourcePropType, id: string): Representative => ({ source, credit: "Unsplash", url: `https://images.unsplash.com/${id}` });
const commons = (source: ImageSourcePropType, credit: string, url: string): Representative => ({ source, credit, url });

const AMERICAN = commons(require("../../assets/photos/american.jpg"), "Dan Gold danielcgold, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Friends_eating_lunch_in_diner_(Unsplash).jpg");
const ARCADE = commons(require("../../assets/photos/arcade.jpg"), "Arcade Perfect, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Retrovolt_Arcade_2017_-_Arcade_Machines_1.jpg");
const ATTRACTION = commons(require("../../assets/photos/attraction.jpg"), "bluesbby from Mountain View, USA, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Carousel_(9652864007).jpg");
const BAGEL = commons(require("../../assets/photos/bagel.jpg"), "LinguisticsGirl.Librarian, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Lox_Bagel_Sandwich_with_Cream_Cheese_Schmear_Onion_Tomato.jpg");
const BAR = commons(require("../../assets/photos/bar.jpg"), "Bernt Rostad from Oslo, Norway, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Taps_@_McGivney%E2%80%99s_(15089278651).jpg");
const BOOKSHOP = commons(require("../../assets/photos/bookshop.jpg"), "Immanuel Giel, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Richard_Booth%27s_Bookshop_09.jpg");
const BOWLING = commons(require("../../assets/photos/bowling.jpg"), "Peter Cooper Jr., CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Candlepin_ball_about_to_hit_remaining_pins,_Bayberry_2026-02-28.jpg");
const BREAKFAST = commons(require("../../assets/photos/breakfast.jpg"), "Gabriel Gurrola gabrielgurrola, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Eating_Pancakes_(Unsplash).jpg");
const BURGER = commons(require("../../assets/photos/burger.jpg"), "Horacio Cambeiro, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Homemade_hamburgers_and_french_fries_from_Argentina.jpg");
const CAFE = unsplash(require("../../assets/photos/cafe.jpg"), "photo-1554118811-1e0d58224f24");
const CARIBBEAN = commons(require("../../assets/photos/caribbean.jpg"), "Naotake Murayama, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Jerk_Chicken_with_Jambalaya_and_Corn_Salad.jpg");
const CHINESE = commons(require("../../assets/photos/chinese.jpg"), "Stewart from Taipei, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Shrimp_shaomais_by_Stewart_at_Din_Tai_Fung_in_Taipei.jpg");
const CINEMA = commons(require("../../assets/photos/cinema.jpg"), "Mojmir Churavy, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Kino_Atlas_Interier_J.jpg");
const COFFEE = unsplash(require("../../assets/photos/coffee.jpg"), "photo-1509042239860-f550ce710b93");
const COMMUNITY = commons(require("../../assets/photos/community.jpg"), "Missvain, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Mendocino_County_Foodies_Potluck_and_Cookbook_Exchange_-_March_2024_-_Sarah_Stierch_11.jpg");
const CULTURE = unsplash(require("../../assets/photos/culture.jpg"), "photo-1577720643272-265f09367456");
const EVENT_SITE = commons(require("../../assets/photos/event_site.jpg"), "Pierre Marshall, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Jericho_Street_Fair_stalls,_2021.jpg");
const FRENCH = commons(require("../../assets/photos/french.jpg"), "Missvain, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Steak_frites_at_The_Bar_at_MacArthur_Place_in_Sonoma_-_Sarah_Stierch.jpg");
const GARDEN = commons(require("../../assets/photos/garden.jpg"), "DC Gardens, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:U.S._Botanic_Garden_in_May_(23695067931).jpg");
const GREEK = commons(require("../../assets/photos/greek.jpg"), "Tamorlan, CC BY 3.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Plate_with_Gyros_Vegetables.jpg");
const INDIAN = commons(require("../../assets/photos/indian.jpg"), "Jan Helebrant, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Food_Indian_butter_chicken_(52843424475).jpg");
const ITALIAN = commons(require("../../assets/photos/italian.jpg"), "jeffreyw, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Spaghetti_and_meatballs_1.jpg");
const JAPANESE = commons(require("../../assets/photos/japanese.jpg"), "Blue Lotus, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Bento_at_Hanabishi,_Koyasan.jpg");
const KOREAN = commons(require("../../assets/photos/korean.jpg"), "Douglas Paul Perkins, CC BY 3.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Bibimbap_in_Jeonju.jpg");
const LATIN_AMERICAN = commons(require("../../assets/photos/latin_american.jpg"), "Luca Nebuloni, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Arepas_(32187739776).jpg");
const LIBRARY = commons(require("../../assets/photos/library.jpg"), "Samuel Zeller samuelzeller, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Reading_room_(Unsplash).jpg");
const LIVE_MUSIC = commons(require("../../assets/photos/live_music.jpg"), "Daniel Ebersole danielebersole, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Silhouettes_against_pale_stage_smoke_(Unsplash).jpg");
const MARKET = commons(require("../../assets/photos/market.jpg"), "Myotus, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Richfield_Farmers_Market-11.jpg");
const MEDITERRANEAN = commons(require("../../assets/photos/mediterranean.jpg"), "Guilhem Vellut from Paris, France, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Hummus_@_Kaza_plate_@_Kaza_Maza_@_Montparnasse_@_Paris_(34185040806).jpg");
const MEXICAN = commons(require("../../assets/photos/mexican.jpg"), "Evgeny Krivosheev, Public domain, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Tacos_on_a_plate.jpg");
const MIDDLE_EASTERN = commons(require("../../assets/photos/middle_eastern.jpg"), "young shanahan, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Food_in_Israel.jpg");
const NIGHTCLUB = commons(require("../../assets/photos/nightclub.jpg"), "Vyacheslav Argenberg, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Popovka,_DJ_Martin_Landers,_Crimea.jpg");
const PARK = commons(require("../../assets/photos/park.jpg"), "Abubakr Saeed, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Urban_Forest_of_London_-_Flickr_-_Abubakr_Saeed.jpg");
const PASTRY = unsplash(require("../../assets/photos/pastry.jpg"), "photo-1555507036-ab1f4038808a");
const PIZZA = commons(require("../../assets/photos/pizza.jpg"), "ノボホショコロトソ, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Pizza_Margherita_%E3%83%94%E3%82%B6%E3%83%BB%E3%83%9E%E3%83%AB%E3%82%B2%E3%83%AA%E3%83%BC%E3%82%BF.jpg");
const RAMEN = commons(require("../../assets/photos/ramen.jpg"), "City Foodsters, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Tsukemen_at_a_Tokyo_restaurant.jpg");
const RESTAURANT = commons(require("../../assets/photos/restaurant.jpg"), "P1898, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Bahay_ni_Cabel_Heritage_Restaurant_2026-06-15Interior_floors_06.jpg");
const SANDWICH = commons(require("../../assets/photos/sandwich.jpg"), "jeffreyw, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Mmm..._Pastrami_on_deli_rye_with_sauerkraut_(6199321124).jpg");
const SEAFOOD = commons(require("../../assets/photos/seafood.jpg"), "Archangel12, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Normandy_%2710-_Port-en-Bessin-Huppain_(4826326884).jpg");
const SPANISH = commons(require("../../assets/photos/spanish.jpg"), "Ken Hawkins from SC, USA, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Tapas_plate_(6938398411).jpg");
const SUSHI = commons(require("../../assets/photos/sushi.jpg"), "Nesnad, CC BY 2.5, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:2007feb-sushi-odaiba-manytypes.jpg");
const THAI = commons(require("../../assets/photos/thai.jpg"), "Shreveport-Bossier Convention and Tourist Bureau, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Danh%27s_Garden,_Shreveport,_LA.jpg");
const THEATRE = commons(require("../../assets/photos/theatre.jpg"), "Andypiper from Ann Arbor, Michigan, USA, CC BY 2.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Michigan_Theater_Seats.jpg");
const VIETNAMESE = commons(require("../../assets/photos/vietnamese.jpg"), "Andy Li, CC0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Pho_Bo_by_Banh_%26_Mee_in_Kirkgate_Market.jpg");
const VIEWPOINT = commons(require("../../assets/photos/viewpoint.jpg"), "Larry D. Moore, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Overlook_View_Hill_Country_SNA_Texas_2023.jpg");
const WATERFRONT = commons(require("../../assets/photos/waterfront.jpg"), "Hayden Soloviev, CC BY 4.0, via Wikimedia Commons (cropped)", "https://commons.wikimedia.org/wiki/File:Riverside_Promenade_on_%C3%8Ele_d%E2%80%99Orl%C3%A9ans.jpg");

// Generated illustrations are bundled, never loaded as venue or performer photos.
const illustration = (source: ImageSourcePropType, key: string, of: string): Representative => ({
  source, key: `illustration:${key}`, url: null, credit: "AI-generated illustration", of,
});
const AI_POTTERY = illustration(require("../../assets/photos/illustration-pottery.jpg"), "pottery", "pottery painting");
const AI_ARCHERY = illustration(require("../../assets/photos/illustration-archery.jpg"), "archery", "an indoor archery range");
const AI_MINIATURE_GOLF = illustration(require("../../assets/photos/illustration-miniature-golf.jpg"), "miniature-golf", "miniature golf");
const AI_CLIMBING = illustration(require("../../assets/photos/illustration-climbing.jpg"), "climbing", "indoor bouldering");
const AI_BOWLING = illustration(require("../../assets/photos/illustration-bowling.jpg"), "bowling", "a bowling alley");
const AI_BILLIARDS = illustration(require("../../assets/photos/illustration-billiards.jpg"), "billiards", "a billiards table");
const AI_CANDLE_MAKING = illustration(require("../../assets/photos/illustration-candle-making.jpg"), "candle-making", "a candle-making workshop");
const AI_ICE_SKATING = illustration(require("../../assets/photos/illustration-ice-skating.jpg"), "ice-skating", "ice skating");
const AI_VIRTUAL_REALITY = illustration(require("../../assets/photos/illustration-virtual-reality.jpg"), "virtual-reality", "virtual reality games");
const AI_CINEMA_RED = illustration(require("../../assets/photos/illustration-cinema-red.jpg"), "cinema-red", "a cinema auditorium");
const AI_CINEMA_POPCORN = illustration(require("../../assets/photos/illustration-cinema-popcorn.jpg"), "cinema-popcorn", "popcorn in a cinema");
const AI_CINEMA_BLUE = illustration(require("../../assets/photos/illustration-cinema-blue.jpg"), "cinema-blue", "a historic cinema auditorium");
const AI_JAZZ = illustration(require("../../assets/photos/illustration-jazz.jpg"), "jazz", "a small jazz performance");
const AI_ACOUSTIC = illustration(require("../../assets/photos/illustration-acoustic.jpg"), "acoustic", "an acoustic music performance");
const AI_CONCERT = illustration(require("../../assets/photos/illustration-concert.jpg"), "concert", "a small concert");
const AI_PAINTING = illustration(require("../../assets/photos/illustration-painting.jpg"), "painting", "a painting workshop");
const AI_GALLERY = illustration(require("../../assets/photos/illustration-gallery.jpg"), "gallery", "an art gallery");
const AI_THEATRE = illustration(require("../../assets/photos/illustration-theatre.jpg"), "theatre", "a small theatre");
const AI_CAFE_TABLE = illustration(require("../../assets/photos/illustration-cafe-table.jpg"), "cafe-table", "coffee and a pastry");
const AI_CAFE_COUNTER = illustration(require("../../assets/photos/illustration-cafe-counter.jpg"), "cafe-counter", "a cafe counter");
const AI_CAFE_ROOM = illustration(require("../../assets/photos/illustration-cafe-room.jpg"), "cafe-room", "a cafe interior");
const AI_ICE_CREAM_CUP = illustration(require("../../assets/photos/illustration-ice-cream-cup.jpg"), "ice-cream-cup", "gelato in a cup");
const AI_ICE_CREAM_CONE = illustration(require("../../assets/photos/illustration-ice-cream-cone.jpg"), "ice-cream-cone", "an ice cream cone");
const AI_CREPE = illustration(require("../../assets/photos/illustration-crepe.jpg"), "crepe", "a dessert crêpe");
const AI_MEZZE = illustration(require("../../assets/photos/illustration-mezze.jpg"), "mezze", "shared small plates");
const AI_RESTAURANT_BOOTH = illustration(require("../../assets/photos/illustration-restaurant-booth.jpg"), "restaurant-booth", "a restaurant table");
const AI_RESTAURANT_LUNCH = illustration(require("../../assets/photos/illustration-restaurant-lunch.jpg"), "restaurant-lunch", "a casual restaurant lunch");
const AI_RIVERFRONT = illustration(require("../../assets/photos/illustration-riverfront.jpg"), "riverfront", "a riverfront promenade");
const AI_PARK_WINTER = illustration(require("../../assets/photos/illustration-park-winter.jpg"), "park-winter", "a winter park");
const AI_PARK_GREEN = illustration(require("../../assets/photos/illustration-park-green.jpg"), "park-green", "a park by the water");
const AI_LIBRARY_SHELVES = illustration(require("../../assets/photos/illustration-library-shelves.jpg"), "library-shelves", "library bookshelves");
const AI_BOOKSHOP = illustration(require("../../assets/photos/illustration-bookshop.jpg"), "bookshop", "a bookshop");
const AI_LIBRARY_ROOM = illustration(require("../../assets/photos/illustration-library-room.jpg"), "library-room", "a library reading room");
const AI_HOLIDAY_LIGHTS = illustration(require("../../assets/photos/illustration-holiday-lights.jpg"), "holiday-lights", "holiday lights in a plaza");
const AI_FESTIVAL = illustration(require("../../assets/photos/illustration-festival.jpg"), "festival", "a street festival");
const AI_PUBLIC_ART = illustration(require("../../assets/photos/illustration-public-art.jpg"), "public-art", "an outdoor mural");
const AI_GOLF_SIM_1 = illustration(require("../../assets/photos/illustration-golf-sim-1.jpg"), "golf-sim-1", "an indoor golf simulator");
const AI_GOLF_SIM_2 = illustration(require("../../assets/photos/illustration-golf-sim-2.jpg"), "golf-sim-2", "an indoor golf simulator room");
const AI_BOARD_GAMES = illustration(require("../../assets/photos/illustration-board-games.jpg"), "board-games", "a board game gathering");
const AI_TABLE_TENNIS = illustration(require("../../assets/photos/illustration-table-tennis.jpg"), "table-tennis", "an indoor table tennis space");
const AI_KARAOKE = illustration(require("../../assets/photos/illustration-karaoke.jpg"), "karaoke", "a karaoke lounge");
const AI_ESCAPE_ROOM = illustration(require("../../assets/photos/illustration-escape-room.jpg"), "escape-room", "an escape room");
const AI_YOGA = illustration(require("../../assets/photos/illustration-yoga.jpg"), "yoga", "a yoga class");
const AI_DANCE_FITNESS = illustration(require("../../assets/photos/illustration-dance-fitness.jpg"), "dance-fitness", "a group dance fitness class");
const AI_JEWELRY = illustration(require("../../assets/photos/illustration-jewelry.jpg"), "jewelry", "a jewelry-making workshop");

const AI_KIDS_DANCE = illustration(require("../../assets/photos/illustration-kids-dance.jpg"), "kids-dance", "a children’s dance class");
const AI_PICKLEBALL = illustration(require("../../assets/photos/illustration-pickleball.jpg"), "pickleball", "pickleball equipment on a court");
const AI_ICE_SKATING_2 = illustration(require("../../assets/photos/illustration-ice-skating-2.jpg"), "ice-skating-2", "an ice skating rink");
const AI_ARCHERY_2 = illustration(require("../../assets/photos/illustration-archery-2.jpg"), "archery-2", "an archery target");
const AI_POTTERY_2 = illustration(require("../../assets/photos/illustration-pottery-2.jpg"), "pottery-2", "a pottery painting studio");
const AI_GOLF_SIM_3 = illustration(require("../../assets/photos/illustration-golf-sim-3.jpg"), "golf-sim-3", "an indoor golf simulator");
const AI_PHOTO_BOOTH = illustration(require("../../assets/photos/illustration-photo-booth.jpg"), "photo-booth", "a photo booth");
const AI_CLIMBING_2 = illustration(require("../../assets/photos/illustration-climbing-2.jpg"), "climbing-2", "an indoor climbing wall");
const AI_COMEDY = illustration(require("../../assets/photos/illustration-comedy.jpg"), "comedy", "a stand-up comedy stage");

const BY_CATEGORY: Readonly<Record<string, readonly Representative[]>> = {
  restaurant: [AI_RESTAURANT_BOOTH, AI_RESTAURANT_LUNCH, RESTAURANT],
  cafe: [AI_CAFE_ROOM, AI_CAFE_TABLE, AI_CAFE_COUNTER, CAFE, COFFEE],
  dessert: [PASTRY, AI_CREPE],
  bar: [BAR],
  museum: [CULTURE, AI_GALLERY],
  gallery: [AI_GALLERY, CULTURE],
  arts_centre: [CULTURE, AI_GALLERY],
  theatre: [AI_THEATRE, THEATRE],
  cinema: [AI_CINEMA_RED, AI_CINEMA_POPCORN, AI_CINEMA_BLUE, CINEMA],
  live_music: [AI_ACOUSTIC, AI_CONCERT, AI_JAZZ, LIVE_MUSIC],
  community: [COMMUNITY],
  market: [MARKET, AI_FESTIVAL],
  park: [AI_PARK_GREEN, PARK, AI_PARK_WINTER],
  garden: [GARDEN],
  waterfront: [AI_RIVERFRONT, WATERFRONT],
  viewpoint: [VIEWPOINT],
  attraction: [ATTRACTION],
  library: [AI_LIBRARY_ROOM, AI_LIBRARY_SHELVES, LIBRARY],
  bookshop: [AI_BOOKSHOP, BOOKSHOP],
  bowling: [AI_BOWLING, BOWLING],
  arcade: [ARCADE],
  nightclub: [NIGHTCLUB],
  event_site: [AI_FESTIVAL, EVENT_SITE],
};

/** A food place's cuisine, by its filter id: the photo and what it shows. */
const BY_SUBJECT: Readonly<Record<string, readonly Representative[]>> = {
  pottery: [AI_POTTERY, AI_POTTERY_2],
  archery: [AI_ARCHERY, AI_ARCHERY_2],
  miniature_golf: [AI_MINIATURE_GOLF],
  climbing: [AI_CLIMBING, AI_CLIMBING_2],
  billiards: [AI_BILLIARDS],
  candle_making: [AI_CANDLE_MAKING],
  ice_skating: [AI_ICE_SKATING, AI_ICE_SKATING_2],
  skating: [{ ...AI_ICE_SKATING_2, of: "skating" }],
  virtual_reality: [AI_VIRTUAL_REALITY],
  painting: [AI_PAINTING],
  ice_cream: [AI_ICE_CREAM_CUP, AI_ICE_CREAM_CONE],
  crepe: [AI_CREPE],
  jazz: [AI_JAZZ, LIVE_MUSIC],
  holiday_lights: [AI_HOLIDAY_LIGHTS],
  public_art: [AI_PUBLIC_ART],
  golf_simulator: [AI_GOLF_SIM_1, AI_GOLF_SIM_2, AI_GOLF_SIM_3],
  board_games: [AI_BOARD_GAMES],
  table_tennis: [AI_TABLE_TENNIS],
  karaoke: [AI_KARAOKE],
  escape_game: [AI_ESCAPE_ROOM],
  yoga: [AI_YOGA],
  dance_fitness: [AI_DANCE_FITNESS],
  jewelry_design: [AI_JEWELRY],
  kids_dance: [AI_KIDS_DANCE],
  pickleball: [AI_PICKLEBALL],
  photo_booth: [AI_PHOTO_BOOTH],
  comedy: [AI_COMEDY, AI_THEATRE, THEATRE],
};

const BY_CUISINE: Readonly<Record<string, Representative>> = {
  pizza: { ...PIZZA, of: "pizza" },
  italian: { ...ITALIAN, of: "pasta" },
  chinese: { ...CHINESE, of: "dim sum" },
  japanese: { ...JAPANESE, of: "a bento" },
  sushi: { ...SUSHI, of: "sushi" },
  ramen: { ...RAMEN, of: "ramen" },
  mexican: { ...MEXICAN, of: "tacos" },
  thai: { ...THAI, of: "pad thai" },
  indian: { ...INDIAN, of: "a curry" },
  korean: { ...KOREAN, of: "bibimbap" },
  vietnamese: { ...VIETNAMESE, of: "pho" },
  american: { ...AMERICAN, of: "a diner meal" },
  burger: { ...BURGER, of: "a burger" },
  french: { ...FRENCH, of: "a bistro dish" },
  greek: { ...GREEK, of: "Greek food" },
  mediterranean: { ...MEDITERRANEAN, of: "mezze" },
  middle_eastern: { ...MIDDLE_EASTERN, of: "falafel" },
  seafood: { ...SEAFOOD, of: "seafood" },
  spanish: { ...SPANISH, of: "tapas" },
  caribbean: { ...CARIBBEAN, of: "Caribbean food" },
  latin_american: { ...LATIN_AMERICAN, of: "arepas" },
  breakfast: { ...BREAKFAST, of: "pancakes" },
  bagel: { ...BAGEL, of: "a bagel" },
  sandwich: { ...SANDWICH, of: "a deli sandwich" },
};

/** Kinds of place whose cuisine says what they look like. */
const CUISINE_ALTERNATIVES: Readonly<Record<string, readonly Representative[]>> = { mediterranean: [AI_MEZZE], greek: [AI_MEZZE], middle_eastern: [AI_MEZZE] };

const FOOD: ReadonlySet<string> = new Set(["restaurant", "cafe"]);

const own = <T>(o: Readonly<Record<string, T>>, key: string): T | undefined => (Object.prototype.hasOwnProperty.call(o, key) ? o[key] : undefined);
const NONE: readonly Representative[] = [];
const cache = new Map<string, readonly Representative[]>();

/** Stable pools per subject and first pictured cuisine. Keep cuisine-specific photos first. */
export function representativePhotos(categoryId: string, cuisines?: readonly { id: string }[], context?: PhotoSubject): readonly Representative[] {
  const subject = context ? photoSubject(context) : categoryId;
  const cuisine = FOOD.has(subject) ? cuisines?.find((c) => own(BY_CUISINE, c.id))?.id : undefined;
  const key = `${subject}|${cuisine ?? ""}`;
  let photos = cache.get(key);
  if (!photos) {
    const kind = own(BY_SUBJECT, subject) ?? own(BY_CATEGORY, subject) ?? NONE;
    const dish = cuisine ? own(BY_CUISINE, cuisine) : undefined;
    photos = dish ? [dish, ...(own(CUISINE_ALTERNATIVES, cuisine!) ?? []), ...kind] : kind;
    cache.set(key, photos);
  }
  return photos;
}

/** Now and Happening share the whole page, so choose different relevant lead placeholders. */
export function representativeForItem(item: RecommendationItem, page?: readonly RecommendationItem[]): readonly Representative[] {
  const forItem = (pick: RecommendationItem) => representativePhotos(pick.category.id, pick.cuisines, pick);
  if (!page?.some(p => p.id === item.id)) return forItem(item);
  // Reserve illustrations for cards that actually need them before cards with a valid
  // place photo or an outdoor aerial lead. The latter can still fall back if it fails.
  const needsStandIn = (pick: RecommendationItem) =>
    !pick.photos.some(p => safeHttpsUrl(p.url, /^(upload|thumb)\.wikimedia\.org$/)) &&
    (preferIllustration(pick) || !AERIAL_FIRST.has(pick.category.id) ||
      !safeHttpsUrl(pick.aerial?.url, /^orthos\.its\.ny\.gov$/));
  const pools = [...page.filter(needsStandIn), ...page.filter(p => !needsStandIn(p))]
    .map(pick => ({ id: pick.id, photos: forItem(pick) }));
  return distinctLeads(pools, photo => photo.url ?? photo.key).get(item.id) ?? forItem(item);
}
