import type { GuideVenue } from "./guide.js";

const pistachioCrepe = "Pistachio Lovers crêpe with white chocolate ($13.49 on ChowNow before tax). Call 914-202-9558 for price and last orders.";
const chocolateHousePickupHours = "Mo-Th 14:00-23:45, Fr-Sa 13:00-00:45, Su 12:00-23:45";
const lostBoroughHours = "Su-Th 11:00-21:00; Fr-Sa 11:00-22:00";
const lostBoroughTip = "Ask about a scoop of Bizcocho with guava jam to go. Call 914-810-4604 for hours and prices.";

export const FOOD_GUIDE: GuideVenue[] = [
  {
    key: "whitebird_tavern", area: "bronxville", name: "Whitebird Tavern", category: "restaurant",
    lat: 40.9413763, lon: -73.8373709, pin: "Bronxville capture, OpenStreetMap node 7938969567",
    address: "32 Palmer Avenue, Bronxville, NY 10708", phone: "+1 914-346-5242",
    renamedFrom: { node: "node/7938969567", name: "Henry's Bar-Grill", phone: "+1 914-346-5242" },
    url: "https://www.whitebirdtavern.com/", sources: ["https://www.henrysbronxville.com/", "https://www.openstreetmap.org/node/7938969567"],
    menu: { url: "https://www.whitebirdtavern.com/menus", items: [
      { name: "Shishito peppers", cents: 1200 }, { name: "Crudo trio", cents: 2800 },
    ] },
    // Kitchen hours only. Do not extend a meal into the unspecified later bar service.
    hours: "Mo-Sa 15:00-23:30; Su off; 2026 Dec 24-25 unknown",
    kitchenHours: "Mo-Sa 15:00-23:30; Su off; 2026 Dec 24-25 unknown",
    through: "2026-12-30", admission: "unknown",
    tipBudget: { perPerson: 28, alternatives: [{
      perPerson: 12, text: "For a snack, ask for the blistered shishito peppers with lemon zest. $12 before tax and tip.",
    }] },
    tip: "Try the crudo trio with tuna, yellowtail and salmon. The dinner menu lists it at $28 before tax and tip.",
  },
  {
    key: "east_harbor_yonkers", area: "bronxville", name: "East Harbor Seafood Restaurant", category: "restaurant",
    lat: 40.9524076, lon: -73.8435761, pin: "Bronxville capture, OpenStreetMap node 6393154641",
    address: "1560 Central Park Ave, Yonkers, NY 10710", phone: "+1 914-961-0100",
    url: "https://www.eastharboryonkersny.com/", sources: [
      "https://www.openstreetmap.org/node/6393154641",
      "https://find-open.com/yonkers/east-harbor-seafood-restaurant-722512",
    ],
    cuisines: ["chinese", "sushi"],
    menu: { url: "https://order.eastharboryonkersny.com/order/chinese-menu/menu", items: [
      { name: "Pork dumplings (6)", cents: 675 }, { name: "Small chicken lo mein", cents: 850 },
      { name: "Sesame chicken (D10)", cents: 1295 },
    ] },
    hours: "Mo-Th 11:00-22:00; Fr-Sa 11:00-22:30; Su 11:00-21:30; 2026 Dec 24-25 unknown",
    through: "2026-12-30", admission: "walk_in",
    tipBudget: { perPerson: 8.50 },
    tip: "Try the small chicken lo mein for $8.50 before tax. Ask about the separate sushi menu if you want to share.",
    // The public listings agree from 11:30 am. New Year hours and table availability are unconfirmed.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-10",
      hours: "Mo-Th 11:30-22:00; Fr-Sa 11:30-22:30; Su 11:30-21:30", admission: "unknown",
      tip: "Try the small chicken lo mein ($8.50 before tax on the pickup menu). Call to check table space and dine-in prices.",
    },
  },
  {
    key: "tuckd_away", area: "bronxville", name: "Tuck'd Away Bar and Grill", category: "restaurant",
    lat: 40.9513263, lon: -73.8289924, pin: "Bronxville capture, OpenStreetMap node 8600254142",
    address: "90 Yonkers Avenue, Tuckahoe, NY 10707", phone: "+1 914-222-9162",
    url: "https://tuckedaway90.com/", sources: ["https://tuckedaway90.com/contact/",
      "https://find-open.com/tuckahoe/tuckd-away-bar-grill-4377706",
      "https://www.tripadvisor.co.uk/Restaurant_Review-g48742-d7787410-Reviews-Tuck_d_Away-Tuckahoe_New_York.html"],
    cuisines: ["american", "wings"],
    menu: { url: "https://tuckedaway90.com/dinner/", items: [
      { name: "Jumbo wings (6)", cents: 1000 }, { name: "Fried pickles", cents: 1100 },
      { name: "Pretzel bites", cents: 1000 },
    ] },
    // Listed venue hours. No separate kitchen cutoff published.
    hours: "Su-Th 11:30-22:00; Fr-Sa 11:30-23:00; 2026 Dec 24-25 unknown",
    through: "2026-12-30", admission: "reservation_available",
    tipBudget: { perPerson: 10 },
    tip: "Try six Scarpariello wings ($10 before tax). Call about last orders if going late. Sunday brunch runs until 3 pm.",
    // Dec 28 recheck. The restaurant links its branded ordering site, which lists earlier
    // carryout cutoffs and different prices. Dine-in hours, table waits and last orders remain unconfirmed.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-10",
      hours: '2027 Jan 02-10 Su-Th 12:00-21:15 open "Pickup hours"; 2027 Jan 02-10 Fr-Sa 12:00-22:15 open "Pickup hours"' +
        ' || 2027 Jan 02-10 unknown "Dine-in hours unconfirmed"',
      admission: "unknown",
      url: "https://www.tuckdawaygrill.com/",
      menu: { url: "https://www.tuckdawaygrill.com/", items: [
        { name: "Bone-in jumbo wings (6), pickup", cents: 1100 }, { name: "Tomato soup, pickup", cents: 900 },
      ] },
      tipBudget: { perPerson: 11, alternatives: [{
        perPerson: 9, text: "Warm up with tomato soup ($9 on the pickup menu before tax and fees). Call for a table, dine-in prices and last orders.",
      }] },
      tip: "Try six Scarpariello wings ($11 on the pickup menu before tax and fees). Call for a table, dine-in prices and last orders.",
    },
  },
  {
    key: "rosies_bistro", area: "bronxville", name: "Rosie's Bistro Italiano", category: "restaurant",
    lat: 40.9413035, lon: -73.8379037, pin: "Bronxville capture, OpenStreetMap node 12222666168",
    address: "10 Palmer Avenue, Bronxville, NY 10708", phone: "+1 914-793-2000",
    url: "https://www.rosiesbronxville.com/", sources: ["https://www.opentable.com/r/rosies-bistro-italiano"],
    cuisines: ["italian"],
    // The old dinner PDF no longer establishes current prices or lunch availability.
    // The restaurant lists noon opening. The closing times come from the dinner listing.
    hours: "Mo-Th 12:00-22:00; Fr-Sa 12:00-23:00; Su 12:00-21:00; 2026 Dec 24-25 unknown",
    through: "2026-12-30", admission: "unknown",
    tip: "Ask about the pasta specials and prices. Mon–Sat lunch runs noon to 3 pm, then dinner. Sunday is dinner all day.",
  },
  {
    key: "rory_dolans", area: "yonkers", name: "Rory Dolan’s", category: "restaurant",
    lat: 40.904811, lon: -73.868736, pin: "Roadtrippers address pin for 890 McLean Avenue",
    address: "890 McLean Ave, Yonkers, NY 10704", phone: "+1 914-776-2946",
    url: "https://www.rorydolans.com/contact", sources: ["https://www.rorydolans.com/events",
      "https://maps.roadtrippers.com/us/yonkers-ny/food-drink/rory-dolans-restaurant-bar-yonkers-ny",
      "https://www.tax.ny.gov/pdf/publications/sales/pub718.pdf",
      "https://www.yonkersny.gov/DocumentCenter/View/16862/FY27-Adopted-Budget#page=8"],
    menu: { url: "https://www.rorydolans.com/menus/late-night-menu", items: [
      { name: "Fried pickles", cents: 1595 }, { name: "Chipotle black bean burger", cents: 1795 },
      { name: "Shepherd’s pie", cents: 1995 },
    ] },
    // Dec 29 check. Contact lists the venue until 4 am and late food until 3 am. Events gives 1 am for the kitchen.
    // Use the earlier planning bound for late food and skip unconfirmed New Year holiday service and carryover.
    hours: "Mo-Su 11:00-04:00, 2026 Dec 31 unknown, 2027 Jan 01 unknown, 2027 Jan 02 00:00-04:00 unknown",
    kitchenHours: "2026 Dec 29 22:00-01:00, 2026 Dec 30 22:00-24:00, 2027 Jan 02-09 22:00-01:00, 2027 Jan 10 22:00-24:00",
    reviewed: "2026-12-29", through: "2027-01-10", admission: "unknown", suggestedMinimum: 45, typical: 60,
    // One least-priced whole late-menu dish is $15.95, or $17.37 with Yonkers sales tax.
    price: { unknown: true, min: 17.37 },
    tipBudget: { perPerson: 26, alternatives: [
      { perPerson: 23, text: "Try the chipotle black bean burger ($17.95 before tax and tip). Call to check kitchen hours and entry." },
      { perPerson: 18, text: "For takeout, try fried pickles ($15.95 before tax). Call to confirm last orders, pickup price and entry." },
    ] },
    tip: "Try shepherd’s pie ($19.95 before tax and tip). Plan to order before 1am. Call to check last orders, tables and age rules.",
  },
  {
    key: "lost_borough_yonkers", area: "yonkers", name: "Lost Borough Ice Cream", category: "dessert",
    lat: 40.93572, lon: -73.900784, pin: "Restaurant.voyage and Atly storefront pins at One Larkin Plaza",
    address: "One Larkin Plaza, Yonkers, NY 10701", phone: "+1 914-810-4604",
    url: "https://lostboroughicecream.com/contact",
    sources: ["https://lostboroughicecream.com/menu", "https://restaurant.voyage/business/lost-borough-ice-cream-yonkers",
      "https://www.atly.com/location/LostBoroughIceCream"],
    // Dec 18 check. Walk-ins welcome, but no holiday schedule or posted scoop prices. Flavors rotate.
    hours: lostBoroughHours + "; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown",
    through: "2026-12-30", admission: "walk_in",
    tip: lostBoroughTip,
    // Dec 29: the operator still lists walk-ins and these regular hours. Holiday hours and scoop prices are unposted.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-29", through: "2027-01-12",
      hours: lostBoroughHours, tip: lostBoroughTip,
    },
    date: "Pick a scoop for each other. Ask about Morir Soñando with orange and vanilla. Call 914-810-4604 for hours and prices.",
    friends: "Compare Blackout! and Bizcocho if both are in the case. Call 914-810-4604 for hours and prices.",
    family: "Let the kids pick a scoop to go or ask about seasonal hot chocolate. Call 914-810-4604 for hours and prices.",
  },
  {
    key: "marios_white_plains", area: "white_plains", name: "Mario's Pizza & Restaurant", category: "restaurant", subtype: "counter_service",
    lat: 41.0298099, lon: -73.7657192, pin: "White Plains capture, OpenStreetMap node 13744973880",
    address: "118 Mamaroneck Avenue, White Plains, NY 10601", phone: "+1 914-761-7829", cuisines: ["pizza", "italian"],
    url: "https://www.mariospizzawp.com/home", sources: ["https://www.openstreetmap.org/node/13744973880"],
    menu: { url: "https://www.mariospizzawp.com/Menu/MenuPage", items: [
      { name: "Regular slice", cents: 400 }, { name: "Sicilian slice", cents: 450 },
    ] },
    // Dec 26 recheck: Mario's still lists daily hours and both slice prices. No New Year's hours posted.
    hours: "Mo-Su 11:00-23:00; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-21", through: "2027-01-10", admission: "walk_in",
    tipBudget: { perPerson: 8.50, alternatives: [{
      perPerson: 4, text: "Ask for a regular slice at 118 Mamaroneck ($4 before tax on Mario’s menu). Check what’s hot first.",
    }] },
    tip: "Compare a regular slice with a Sicilian at 118 Mamaroneck ($8.50 before tax). Call to check what’s fresh.",
    family: "Try a regular and a Sicilian slice ($8.50 for both before tax). Let the kids vote on the crust. Check what’s hot.",
    date: "Split a Sicilian and a regular slice at 118 Mamaroneck ($8.50 together before tax). Check what’s fresh first.",
  },
  {
    key: "pokemoto_white_plains", area: "white_plains", name: "Pokémoto", category: "restaurant", subtype: "counter_service",
    lat: 41.0331985, lon: -73.764645, pin: "White Plains capture, OpenStreetMap node 8805934135",
    address: "240 Main Street, White Plains, NY 10601", phone: "+1 914-821-2046", cuisines: ["poke"],
    url: "https://www.pokemoto.com/locations",
    sources: ["https://www.openstreetmap.org/node/8805934135", "https://www.restaurantji.com/ny/white-plains/pokemoto-white-plains-/",
      "https://www.ubereats.com/store/pokemoto-white-plain/gxQrpDjhXf2yc1tgTIqtPw?diningMode=DELIVERY"],
    // The chain lists 10pm. Local listings only support service until 9pm.
    hours: "Mo-Su 11:00-22:00, Mo-Su 21:00-22:00 unknown; 2026 Dec 24-25 unknown",
    reviewed: "2026-12-21", through: "2026-12-30", admission: "walk_in",
    tipBudget: { perPerson: 16.99, alternatives: [{
      perPerson: 6.99, text: "Warm up with saimin, a Hawaiian noodle soup ($6.99 on Uber Eats before tax). Check the counter price.",
    }, {
      perPerson: 3.99, text: "Try Spam musubi, rice and Spam wrapped in seaweed ($3.99 on Uber Eats before tax). Check the counter price.",
    }] },
    tip: "Build a regular poké bowl at 240 Main ($16.99 on Uber Eats before tax). Check extras and the counter price.",
    date: "Try a regular poké bowl and a poké burrito ($16.99 each on Uber Eats before tax). Check the counter price.",
  },
  {
    key: "t_swirl_white_plains", area: "white_plains", name: "T-swirl Crêpe", category: "dessert",
    lat: 41.0289985, lon: -73.7649754, pin: "North American Association listing for 151 Mamaroneck Avenue",
    address: "151 Mamaroneck Avenue, White Plains, NY 10601", phone: "+1 914-358-9295",
    url: "https://t-swirlcrepe.com/order/",
    sources: ["https://toast.app/r/tswirlcrepe-whiteplains/order",
      "https://www.northamericanassociation.com/white-plains/biz/t-swirl-crepe-151-mamaroneck-ave/"],
    // Dec 18. Store hours run 15 minutes past the ordering page. Don't promise counter service in that gap.
    hours: "Su-Th 11:30-22:00; Fr-Sa 11:30-22:45, Su-Th 21:45-22:00 unknown, Fr-Sa 22:30-22:45 unknown" +
      ", 2026 Dec 24-25 unknown, 2026 Dec 31 unknown",
    through: "2026-12-30", admission: "walk_in",
    tipBudget: { perPerson: 13.50, alternatives: [{
      perPerson: 12.50, text: "Try Lychee Romantic with rose custard and raspberries ($12.50 on Toast before tax). Check the counter price.",
    }, {
      perPerson: 9.50, text: "Try the Mini Banana Chocolate crêpe ($9.50 on Toast before tax). Check stock and the counter price.",
    }, {
      perPerson: 3.25, text: "Ask for gelato ($3.25 on Toast before tax). Check flavors and the counter price.",
    }, {
      perPerson: 2.50, text: "Ask about a cookie from the T-swirl Cookie Collection ($2.50 on Toast before tax). Check stock and the counter price.",
    }] },
    tip: "Try Lychee Romantic ($12.50) or Matcha Azuki Bean ($13.50). Listed on Toast before tax. Check the counter price.",
    date: "Share Lychee Romantic and Matcha Azuki Bean ($26 together on Toast before tax). Check the counter price.",
    friends: "Compare Lychee Romantic ($12.50) with Matcha Azuki Bean ($13.50), listed on Toast before tax. Check the counter price.",
    // Dec 29 recheck. The chain and Toast still differ by 15 minutes at close.
    // The published regular schedules do not establish New Year's Eve or Day hours.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-29", through: "2027-01-10",
      hours: "Su-Th 11:30-22:00; Fr-Sa 11:30-22:45, Su-Th 21:45-22:00 unknown, Fr-Sa 22:30-22:45 unknown",
      // The $2.50 cookie is the lowest standalone dessert on the White Plains menu.
      // Use it only to rule out lower caps; counter prices and tax are unconfirmed.
      price: { unknown: true, min: 2.50 },
      tip: "Try Lychee Romantic ($12.50) or Matcha Azuki Bean ($13.50). Toast prices before tax. Check the counter price.",
      menu: { url: "https://tswirlcrepe.toast.site/order/tswirlcrepe-whiteplains", items: [
        { name: "T-swirl Cookie Collection, online menu", cents: 250 },
        { name: "Mini Banana Chocolate crêpe, online menu", cents: 950 },
        { name: "Matcha Azuki Bean, online menu", cents: 1350 },
      ] },
    },
  },
  {
    key: "bronxville_pizza_station", area: "bronxville", name: "Bronxville Pizza Station", category: "restaurant", subtype: "counter_service",
    lat: 40.941341, lon: -73.837551, pin: "Bronxville Overture capture 175d4a94-2bff-4e97-a470-9c4fa86bdcb7",
    address: "26 Palmer Ave, Bronxville, NY 10708", phone: "+1 914-793-9224", cuisines: ["pizza", "italian"],
    url: "https://bronxvillepizzastation.com/",
    sources: ["https://storefront.slicelife.com/restaurants/ny/bronxville/10708/bronxville-pizza-station/menu"],
    // The shop invites walk-ins. Slice stops taking orders half an hour before the posted close.
    hours: "Mo-Su 10:00-23:00, Mo-Su 22:30-23:00 unknown; 2026 Dec 24-25 unknown",
    reviewed: "2026-12-21", through: "2026-12-30", admission: "walk_in",
    tipBudget: { perPerson: 9.50, alternatives: [{
      perPerson: 7, text: "Try a spinach pinwheel at 26 Palmer (Slice list price $7 before tax). Check the counter price and wait.",
    }, {
      perPerson: 1.75, text: "For a snack, ask about mini pepperoni rolls (Slice lists $1.75 before tax). Check the quantity and counter price.",
    }] },
    tip: "Ask for a Buffalo chicken roll at 26 Palmer (Slice list price $9.50 before tax). Check the counter price and wait.",
    family: "Try a spinach and cheese roll (Slice list price $9.50 before tax). Ask what’s hot and check the counter price.",
    date: "Swap bites of Buffalo chicken and spinach-cheese rolls (Slice lists $9.50 each before tax). Check the counter price.",
    // Dec 30 recheck. The shop publishes regular hours, with no separate New Year’s schedule.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-30", through: "2027-01-10",
      hours: "Mo-Su 10:00-23:00, Mo-Su 22:30-23:00 unknown",
      // Slice's lowest regular standalone order is the mini pepperoni roll, before tax.
      price: { unknown: true, min: 1.75 },
      tip: "Pick up a Buffalo chicken roll at 26 Palmer ($9.50 on Slice before tax). Check the counter price and wait.",
    },
  },
  {
    key: "cestras_pizza_new_rochelle", area: "new_rochelle", name: "Cestra’s Pizza 4",
    category: "restaurant", subtype: "counter_service", cuisines: ["pizza", "italian"],
    lat: 40.906021, lon: -73.785702, pin: "Esri PointAddress for 624 Main Street, inside the 622 Main Street county parcel",
    address: "624 Main Street, New Rochelle, NY 10801", phone: "+1 914-636-0800",
    url: "https://eatcestras.com/", sources: [
      "https://eatcestras.com/about",
      "https://newrochelledowntown.com/directory-new_rochelle/listing/cestras-pizza-4/",
      "https://www.restaurantji.com/ny/new-rochelle/the-big-slice-pizzeria-/",
      "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=624+Main+St%2C+New+Rochelle%2C+NY+10801&f=json&outFields=Addr_type%2CMatch_addr",
    ],
    menu: { url: "https://eatcestras.com/menu", items: [
      { name: "Cheese slice", cents: 369 }, { name: "Chocolate chip cookie", cents: 250 },
    ] },
    // Use regular hours after New Year's Day and the later Sunday opening from Restaurantji.
    hours: "2027 Jan 02-10 Mo-We 11:00-21:00; 2027 Jan 02-10 Th-Sa 11:00-22:00; 2027 Jan 02-10 Su 12:00-21:00",
    reviewed: "2026-12-28", through: "2027-01-10", admission: "walk_in",
    tipBudget: { perPerson: 3.69, alternatives: [{
      perPerson: 2.50, text: "Ask for a chocolate chip cookie ($2.50 before tax on the menu). Call to check counter price and wait.",
    }] },
    tip: "Pick up a New York cheese slice ($3.69 before tax on the menu) at 624 Main. Call to check counter price and wait.",
    family: "Let the kids pick a cheese slice to go ($3.69 each before tax on the menu). Call to check counter price and wait.",
  },
  {
    key: "capis_pizza", area: "yonkers", name: "Capi's Pizza", category: "restaurant", subtype: "counter_service",
    lat: 40.935561, lon: -73.886514, pin: "Pizza Explorer map pin at 87 Yonkers Avenue",
    url: "https://www.ubereats.com/store/capis-pizza-corp/juwOCVWHQRK89OpMAm5_iA",
    sources: ["https://www.restaurantji.com/ny/yonkers/capis-pizza-/",
      "https://www.restaurantpro.ai/r/capis-pizza-yonkers", "https://pizzaexplorer.com/us/ny/yonkers/capis-pizza"],
    hours: "Mo-Sa 11:00-22:00; Su 12:00-20:00",
    through: "2026-12-23", admission: "walk_in",
    tip: "Call 914-751-7707 and ask which slices just came out. Try the chicken parm or Buffalo chicken at the counter.",
  },
  {
    key: "fan_szechuan", area: "les", name: "Fan Szechuan", category: "restaurant",
    lat: 40.7190765, lon: -73.9881143, pin: "LES capture, OpenStreetMap node 13069249663",
    address: "103 Essex St, New York, NY 10002", phone: "+1 212-252-8999",
    url: "https://www.fanszechuanny.com/",
    sources: ["https://www.fanszechuanny.com/contact-us", "https://lowereastside.com/restaurants/fan-szechuan/", "https://morel.app/restaurant/fan-szechuan-new-york",
      "https://pos.chowbus.com/online-ordering/store/restaurant/15570",
      "https://www.openstreetmap.org/node/13069249663"],
    cuisines: ["chinese", "szechuan"],
    // Keep the earlier district closing time. Pickup runs later. No holiday hours confirmed.
    hours: "Mo-Sa 11:30-21:30; Su 12:30-21:30; 2026 Dec 24-25 unknown",
    reviewed: "2026-12-22", through: "2026-12-30", admission: "unknown",
    tipBudget: { perPerson: 10.95, alternatives: [{
      perPerson: 9.95, text: "Ask for a scallion pancake at 103 Essex. The pickup menu lists it at $9.95 before tax.",
    }, {
      perPerson: 5, text: "Warm up with mushroom hot and sour soup, listed from $5 for pickup before tax. Ask about size and price.",
    }] },
    solo: "Try the dan dan noodles with minced pork ($10.95 for pickup before tax). Stir from the bottom to coat the noodles.",
    tip: "Share dan dan noodles with minced pork and chili-garlic wontons. The pickup menu lists each at $10.95 before tax.",
  },
  {
    key: "gelateria_sorella", area: "bronxville", name: "Gelateria Sorella", category: "dessert",
    lat: 40.9418385, lon: -73.8342424, pin: "Bronxville capture, OpenStreetMap node 14083494479",
    url: "https://gelateriasorella.com/",
    sources: ["https://gelateriasorella.com/order", "https://toast.app/r/gelateria-sorella-5-pondfield-rd/order",
      "https://www.openstreetmap.org/node/14083494479"],
    // Dec 22. Toast lists Wednesday closed. Do not assume regular hours on Dec 23.
    hours: "Tu-Th 12:00-21:30; Fr-Sa 12:00-22:00; Su 12:00-21:00",
    through: "2026-12-22", admission: "walk_in",
    tipBudget: { perPerson: 7, alternatives: [{
      perPerson: 5, text: "Ask about the chocolate chip cookie with dark chocolate chunks at 5 Pondfield. $5 online before tax.",
    }, {
      perPerson: 4, text: "Ask about the rainbow cookie at 5 Pondfield. $4 online before tax.",
    }] },
    tip: "At 5 Pondfield, ask about the Fronnoli, a cannoli shell filled with ricotta gelato and chocolate chips. $7 online before tax.",
  },
  {
    key: "whistling_rail", area: "bronxville", name: "Whistling Rail", category: "bar", subtype: "cocktail_bar",
    lat: 40.9413164, lon: -73.8351202, pin: "Bronxville capture, OpenStreetMap node 12179324756",
    address: "2 Station Plaza, Bronxville, NY 10708", phone: "+1 914-600-8139",
    url: "https://www.bxvlcoffeehouse.com/whistling-rail.html",
    sources: ["https://www.bxvlcoffeehouse.com/"],
    // The operator lists a separate New Year's Eve party and gives no New Year's Day hours.
    hours: "Th-Sa 17:30-24:00; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    // Reservations aren't needed, but whether a walk-in can be seated is unconfirmed.
    reviewed: "2026-12-26", through: "2027-01-10", admission: "unknown",
    tip: "Find the station’s north lantern for cocktails or mocktails. Last call 11:15pm. No reservations. Call for prices and seats.",
    date: "Pick a seasonal cocktail or mocktail for each other. Last call 11:15pm. No reservations. Call for prices and seats.",
    solo: "Try a seasonal mocktail in the old station’s north room. Last call 11:15pm. No reservations. Call for prices and seats.",
  },
  {
    key: "loreley_beer_garden", area: "les", name: "Loreley Beer Garden", category: "restaurant",
    lat: 40.7213361, lon: -73.9928125, pin: "LES capture, OpenStreetMap node 4745476137",
    address: "7 Rivington Street, New York, NY 10002", phone: "+1 212-253-7077",
    url: "https://www.loreleynyc.com/", sources: ["https://www.loreleynyc.com/menu",
      "https://www.loreleynyc.com/menu/giant-oktoberfest-pretzel",
      "https://www.loreleynyc.com/events", "https://www.loreleynyc.com/heated-winter-wonderland",
      "https://www.loreleynyc.com/where-to-find-shareable-bites-lower-east-side",
      "https://www.openstreetmap.org/node/4745476137"],
    menu: { url: "https://www.loreleynyc.com/menu", items: [
      { name: "Oktoberfest pretzel", cents: 1600 }, { name: "Beyond Burger", cents: 2200 }, { name: "Lobster roll", cents: 3900 },
    ] },
    hours: "Mo-Tu 12:00-24:00; We 12:00-01:00; Th 12:00-02:00; Fr-Sa 12:00-04:00; Su 12:00-24:00; 2026 Dec 24-25 unknown; 2026 Dec 26 00:00-04:00 unknown",
    // The general winter page lists dinner through 11 pm and a midnight kitchen close Friday-Saturday.
    // Do not apply the separate private lounge's 21+ door rule to the restaurant and garden.
    kitchenHours: "Mo-Th 12:00-23:00; Fr-Sa 12:00-24:00; Su 12:00-23:00; 2026 Dec 24-25 unknown",
    through: "2026-12-30", admission: "reservation_available",
    minAge: 0,
    tipBudget: { perPerson: 16 },
    tip: "Walk through the heated Winter Wonderland. Try the $16 giant pretzel before tax and tip. Call about seating.",
  },
  {
    key: "katzs_delicatessen", area: "les", name: "Katz's Delicatessen", category: "restaurant",
    lat: 40.7223431, lon: -73.987353, pin: "LES capture, OpenStreetMap node 1915398676",
    address: "205 East Houston Street, New York, NY 10002", phone: "+1 212-254-2246",
    url: "https://katzsdelicatessen.com/store-menu",
    menu: { url: "https://katzsdelicatessen.com/store-menu", items: [
      { name: "Beef frankfurter", cents: 595 }, { name: "Potato knish", cents: 795 }, { name: "Matzo ball soup", cents: 1095 },
    ] },
    sources: ["https://katzsdelicatessen.com/location", "https://katzsdelicatessen.com/address",
      "https://www.iknowaguy.nyc/post/i-ll-have-what-she-s-having-a-guide-to-eating-at-katz-s-deli",
      "https://www.openstreetmap.org/node/1915398676"],
    // Dec 26 recheck: the deli still lists the weekend schedule and these menu prices.
    // Holiday dates and service carrying over from a holiday into Saturday are unconfirmed.
    hours: "Mo-Th 08:00-23:00; Fr 08:00-24:00; Sa 00:00-24:00; Su 00:00-23:00" +
      "; 2026 Dec 24 08:00-22:30; 2026 Dec 25 unknown; 2026 Dec 26 00:00-08:00 unknown, 2026 Dec 26 08:00-24:00" +
      "; 2026 Dec 31 unknown; 2027 Jan 01 unknown; 2027 Jan 02 00:00-08:00 unknown, 2027 Jan 02 08:00-24:00",
    through: "2027-01-10", admission: "walk_in",
    // Half sandwich with soup ($26.95) plus $1 for pastrami. Soup ($10.95) plus a square knish ($7.95).
    tipBudget: { perPerson: 27.95, alternatives: [{
      perPerson: 18.90,
      text: "Compare split pea and matzo ball soup. With a square potato knish each, it’s $18.90 per person before tax.",
      solo: "Pair matzo ball soup with a square potato knish for $18.90 before tax. Keep your ticket until you pay.",
    }, {
      perPerson: 10.95, text: "Warm up with a bowl of matzo ball soup for $10.95 before tax. Keep your ticket until you pay.",
    }, {
      perPerson: 5.95, text: "Grab an all-beef frankfurter for $5.95 before tax. Keep your ticket until you pay, even if you share.",
    }] },
    tip: "Get half a pastrami on rye with matzo ball soup for $27.95 before tax. Keep every ticket until you pay, even if sharing.",
  },
  {
    key: "opus_lobby_lounge", area: "white_plains", name: "The Opus Lobby Lounge", category: "restaurant",
    lat: 41.0328349, lon: -73.7673733, pin: "White Plains capture, OpenStreetMap node 10135400964",
    url: "https://www.theopuswestchester.com/dining/the-lounge",
    sources: ["https://www.marriott.com/en-us/hotels/nycap-the-opus-westchester-autograph-collection/dining/"],
    // The hotel now serves breakfast only in the lobby. Evening cocktails are upstairs at Bar XI.
    hours: "Mo-Fr 07:00-11:00; Sa-Su 07:00-13:00",
    through: "2026-12-23", admission: "unknown",
    family: "Play I Spy with the lobby décor over breakfast. Call 914-946-5500 about prices and seating for non-guests.",
    tip: "Try a slow lobby breakfast at 3 Renaissance Square. Call 914-946-5500 about prices and seating for non-guests.",
  },
  {
    key: "bar_xi_white_plains", area: "white_plains", name: "Bar XI", category: "bar", subtype: "cocktail_bar",
    lat: 41.0328349, lon: -73.7673733, pin: "The Opus hotel, White Plains capture, OpenStreetMap node 10135400964 (lobby)",
    url: "https://www.theopuswestchester.com/dining/bar-xi",
    sources: ["https://resy.com/cities/white-plains-ny/venues/bar-xi", "https://findingthehudsonvalley.com/2026/04/13/chef-anthony-goncalves-opens-luxury-private-club-and-speakeasy-in-white-plains/"],
    // Access varies by day. Keep the check-first prompt and omit Sunday without published hours.
    hours: "Mo-Sa 16:30-22:00",
    through: "2026-12-23", admission: "reservation",
    tip: "Ask about the Shiso Harmony cocktail and watch the skyline light up from the 42nd floor. Book on Resy Thu–Sat.",
  },
  {
    key: "dumpling_plus_noodle", area: "bronxville", name: "Dumpling + Noodle", category: "restaurant",
    lat: 40.9413542, lon: -73.8375325, pin: "Bronxville capture, OpenStreetMap node 7938969559",
    address: "26 Palmer Ave, Bronxville, NY 10708", phone: "+1 914-779-0902",
    url: "https://www.dumplingplusnoodle.com/menu",
    sources: ["https://www.dumplingplusnoodle.com/noodles-rice", "https://www.dumplingplusnoodle.com/about"],
    // Dec 26 recheck: the restaurant still lists these dining hours and prices. No holiday schedule.
    hours: "Mo-Sa 11:30-20:30; Su 12:00-20:30; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-21", through: "2027-01-10", admission: "reservation_available",
    typical: 60,
    tipBudget: { perPerson: 14.95, alternatives: [{
      perPerson: 13.95, text: "Try R10, roast duck over rice ($13.95 before tax and tip). Call ahead for a table.",
    }, {
      perPerson: 8.95, text: "Try six steamed pork soup dumplings ($8.95 before tax and tip). Call ahead for a table.",
    }, {
      perPerson: 7.95, text: "Try six steamed mushroom and vegetable dumplings ($7.95 before tax and tip). Contains egg. Call ahead for a table.",
    }] },
    tip: "Warm up with the roast duck noodle soup ($14.95 before tax and tip). Call 914-779-0902 for a table.",
    date: "Split roast duck noodle soup and six pork soup dumplings ($23.90 total before tax and tip). Call ahead for a table.",
  },
  {
    key: "jc_fogartys", area: "bronxville", name: "J.C. Fogarty's", category: "restaurant", subtype: "pub",
    lat: 40.9392888, lon: -73.8344786, pin: "Bronxville capture, OpenStreetMap way 851112210",
    url: "https://www.jcfogartys.com/",
    sources: ["https://www.jcfogartys.com/dinner-menu", "https://menusweb.com/restaurants/jc-fogartys-town-tavern-menu-village-of-bronxville"],
    hours: "Su-Th 11:30-22:00; Fr-Sa 11:30-23:00",
    through: "2026-12-23", admission: "unknown",
    solo: "Ask for the Irish lamb stew or the shepherd's pie. Check when the kitchen closes before heading over.",
    tip: "Order the Irish lamb stew and shepherd's pie for the table. Swap a few bites and pick your favorite.",
  },
  {
    key: "bxvl_coffeehouse", area: "bronxville", name: "BXVL Coffeehouse", category: "cafe",
    lat: 40.9413415, lon: -73.8351171, pin: "Bronxville capture, OpenStreetMap node 12179109031",
    address: "2 Station Plaza, Bronxville, NY 10708", phone: "+1 914-600-8139",
    url: "https://www.bxvlcoffeehouse.com/about.html",
    sources: ["https://www.bxvlcoffeehouse.com/cafemenu.html", "https://www.openstreetmap.org/node/12179109031"],
    // South side of the station. Whistling Rail shares the phone, but not the room or hours.
    hours: "Mo-Fr 06:00-14:00; Sa 08:00-14:00; Su off; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-20", through: "2027-01-10", admission: "walk_in",
    solo: "Look for the original waiting-room benches on the station’s south side. Ask about overnight oats and a chai.",
    date: "Try a matcha and a chai at the station. Pick a dream train trip together by the old waiting-room benches.",
    family: "Find the old station benches together. Let the kids pick a fruit topping to ask for on a yogurt parfait.",
    tip: "Meet on the south side of Bronxville station. Ask about fresh scones and spot the original waiting-room benches.",
  },
  {
    key: "slave_to_the_grind", area: "bronxville", name: "Slave To the Grind", category: "cafe",
    lat: 40.9407569, lon: -73.8337657, pin: "Bronxville capture, OpenStreetMap node 7938966034",
    url: "https://www.slavetothegrindcoffeehouse.com/",
    sources: ["https://www.slavetothegrindcoffeehouse.com/contact-us"],
    address: "58 Pondfield Road, Bronxville, NY 10708", phone: "+1 914-961-7777",
    // The contact page closes an hour earlier. The shop asks visitors to call on holidays.
    hours: "Mo-Th 06:30-19:00; Fr-Sa 06:30-20:00; Su 07:00-20:00; " +
      "2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-20", through: "2027-01-10", admission: "walk_in",
    solo: "Warm up with a chai at 58 Pondfield. Ask which beans are in the brew today.",
    tip: "Try a frozen blended coffee or warm up with a chai. Compare your picks at 58 Pondfield Road.",
  },
  {
    key: "nyce_gourmet", area: "yonkers", name: "NYCE Gourmet Deli", category: "restaurant", subtype: "counter_service",
    lat: 40.939225, lon: -73.888563, pin: "196 Ashburton Avenue, Yonkers",
    address: "196 Ashburton Avenue, Yonkers, NY 10701", phone: "+1 914-410-4014",
    url: "https://www.ubereats.com/store/nyce-gourmet-deli/sxxAuGtDQvmp-k2yOr3aUA",
    sources: ["https://postmates.com/store/nyce-gourmet-deli/sxxAuGtDQvmp-k2yOr3aUA",
      "https://www.google.com/maps/search/?api=1&query=40.939225,-73.888563&query_place_id=ChIJAZS67rvtwokRdGikECssTU0"],
    // Rechecked store and pickup listings. Neither is a guarantee of grill service.
    hours: "Mo-Su 06:00-24:00; 2026 Dec 24-25 unknown", reviewed: "2026-12-21", through: "2026-12-30", admission: "walk_in",
    tipBudget: { perPerson: 11.99, alternatives: [{
      perPerson: 7.99, text: "Try The Bronx, a mango, kiwi, strawberry and banana smoothie ($7.99 on Uber Eats before tax). Check the counter price.",
    }] },
    tip: "Ask for chicken over rice ($11.99 on Uber Eats before tax). Call 914-410-4014 to check the grill and counter price.",
  },
  {
    key: "chocolate_house_yonkers", area: "yonkers", name: "Chocolate House Yonkers", category: "dessert",
    lat: 40.953369, lon: -73.8577572, pin: "328 Tuckahoe Rd, Yonkers. Corner directions, Google ChIJ8YpxRgDtwokR7hhTmoEvNCE",
    address: "328 Tuckahoe Rd, Yonkers, NY 10710", phone: "+1 914-202-9558",
    url: "https://chocolatehouseus.com/",
    sources: ["https://direct.chownow.com/order/29911/locations/61552",
      "https://chocolatehouseus.com/menu-chocolatehouse.pdf", "https://www.corner.inc/place/pLHM5rLSaCo1",
      "https://www.google.com/maps/search/?api=1&query=40.953369,-73.8577572&query_place_id=ChIJ8YpxRgDtwokR7hhTmoEvNCE"],
    // The Yonkers pickup listing has narrower weekday and late-night hours. Holiday hours are unverified.
    hours: chocolateHousePickupHours + ", 2026 Dec 24-25 unknown, 2026 Dec 26 00:00-00:45 unknown",
    reviewed: "2026-12-21", through: "2026-12-30", admission: "unknown",
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-27", through: "2027-01-10",
      hours: chocolateHousePickupHours + ", 2027 Jan 02 00:00-00:45 unknown",
      tip: pistachioCrepe,
    },
    // Rechecked the Yonkers pickup menu Dec 27. Budget for the entire order even when sharing.
    tipBudget: { perPerson: 15.99, alternatives: [
      { perPerson: 13.49, text: pistachioCrepe },
      { perPerson: 11.99, text: "Try a strawberry banana Nutella crêpe ($11.99 on ChowNow before tax). Check counter price and last orders." },
      { perPerson: 5.99, text: "Try five chocolate-dipped marshmallows ($5.99 on ChowNow before tax). Check counter price and last orders." },
      { perPerson: 4.29, text: "Pick one scoop of ice cream ($4.29 on ChowNow before tax). Call to check flavors, counter price and last orders." },
    ] },
    family: "Split a strawberry banana Nutella crêpe ($11.99 on ChowNow before tax). Vote for a fruit. Call 914-202-9558 for last orders.",
    date: "Share a Dubai crêpe with kunafa ($15.99 on ChowNow before tax). Call 914-202-9558 for price and last orders.",
    tip: pistachioCrepe,
  },
  {
    key: "lezamas_yonkers", area: "yonkers", name: "Lezama’s Pizza", category: "restaurant", subtype: "counter_service",
    lat: 40.9182793, lon: -73.896328, pin: "Pizza Explorer directions to 444 S Broadway",
    address: "444 S Broadway, Yonkers, NY 10705", phone: "+1 914-613-8484", cuisines: ["pizza"],
    url: "https://www.orderlezamaspizza.com/",
    sources: ["https://pizzaexplorer.com/us/ny/yonkers/lezamas-pizza", "https://www.restaurantji.com/ny/yonkers/i-love-ny-pizza-/",
      "https://storefront.slicelife.com/restaurants/ny/yonkers/10705/i-love-ny-pizza-yonkers/menu",
      "https://coverage-4c508839aa035b2155201abe24dfe349.web.ordersave.com/"],
    // Dec 26 recheck: the store still advertises walk-up slices and Slice confirms the listed prices.
    // Keep the conservative order window and skip unconfirmed New Year's hours.
    hours: "Su-Th 11:00-22:00; Fr-Sa 11:00-23:00, Mo-Su 11:00-12:00 unknown, Su-Th 21:15-22:00 unknown" +
      ", Fr-Sa 21:15-23:00 unknown, 2026 Dec 24-25 unknown, 2026 Dec 31 unknown, 2027 Jan 01 unknown",
    reviewed: "2026-12-21", through: "2027-01-10", admission: "walk_in",
    tipBudget: { perPerson: 6, alternatives: [{
      perPerson: 4, text: "Try a Jamaican beef patty ($4 on Slice before tax). Call to check the counter price and what’s still hot.",
    }, {
      perPerson: 2, text: "Ask about garlic knots ($2 on Slice before tax). Call to check the quantity, counter price and last order.",
    }] },
    tip: "Ask which gourmet slice just came out ($6 on Slice before tax). Call to check the counter price and last order.",
  },
];
