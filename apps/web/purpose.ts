import data from "../../.generated/survival.json" with { type: "json" };
import {
  items,
  jobs,
  type Project,
} from "../../packages/simulation/survival.ts";

// Keep the examples on cards in sync with project requirements and recipes.
const material = new Map<string, Set<string>>(),
  equipment = new Map<string, Set<string>>(),
  work = new Map<string, Set<string>>(),
  research = new Map<string, Set<string>>(),
  made = new Map<string, Set<string>>();
function index(table: Map<string, Set<string>>, id: string, name: string) {
  if (!table.has(id)) table.set(id, new Set());
  table.get(id)!.add(name.replaceAll("_", " "));
}
const examples = (set: Set<string>) => [...set].slice(0, 2).join(" and ");
const short = (id: string) =>
  items[id]?.name.split(" / ")[0] ?? id.replaceAll("_", " ");
function label(j: Project) {
  const product = Object.keys(j.output)[0];
  return product && j.kind === "recipes" ? short(product) : j.name;
}
for (const j of jobs) {
  const name = label(j);
  for (const id of j.requires) index(research, id, name);
  for (const id of Object.keys(j.cost)) index(material, id, name);
  for (const id of j.tools) index(equipment, id, name);
  for (const id of [j.station, ...j.buildings]) index(work, id, name);
  for (const id of Object.keys(j.output))
    index(
      made,
      id,
      j.kind === "recipes"
        ? j.station === "hand"
          ? "hand crafting"
          : j.station
        : j.name,
    );
}
export function studyUse(id: string) {
  const uses = research.get(id);
  return uses
    ? "Needed for " + examples(uses) + "."
    : "Counts toward your research progress for this age.";
}
const supplies: Record<string, string> = {
  flour: "Ground grain for food preparation.",
  raft: "Basic equipment for river travel.",
  paddle: "Basic equipment for river travel.",
  apprentice_kit: "A set of practice materials for learning a trade.",
  calendar_marker: "Records seasonal changes for planning farm work.",
  seasonal_water_tally: "Records seasonal changes for planning farm work.",
  colored_fabric: "Dyed cloth for furnishings and clothing.",
  guided_hand_tool_fixture: "Holds pieces in place for repeated tool work.",
  production_jig: "Holds pieces in place for repeated tool work.",
  laundry_supplies: "Supplies for washing and household cleaning.",
  cleaning_supply: "Supplies for washing and household cleaning.",
  milk: "Produce collected from animals at a barn.",
  egg: "Produce collected from animals at a barn.",
  wax: "A byproduct of keeping bees.",
  leather_goods: "Finished articles made from processed hides.",
  decorative_metal_fitting: "A finished decorative good.",
  metal_ornament: "A finished decorative good.",
  bronze_jewelry: "A finished decorative good.",
  decorative_tile: "A finished decorative good.",
  bronze_needle: "A fine tool for stitching cloth and hides.",
  bronze_age_bed: "A furnishing for a settled household.",
  stool: "A furnishing for a settled household.",
  table: "A furnishing for a settled household.",
  storage_cabinet: "A furnishing for a settled household.",
  handcart: "Load heavy construction materials in Trade to free up pack space.",
  draft_cart: "A cart designed for hauling goods with draft animals.",
  heavy_wagon:
    "Load heavy construction materials in Trade to free up pack space.",
  load_tag: "Identifies a load in transit.",
  reserve_ledger: "Tracks goods kept in reserve.",
  digital_stock_record: "Tracks goods kept in reserve.",
  water_clock: "Measures time for coordinating work.",
  mechanical_clock: "Measures time for coordinating work.",
  cellar_crate: "A container for stored produce.",
  iron_ore_grade_sample: "A specimen for assessing ore quality.",
  iron_slag: "A byproduct of metalworking.",
  steelworking_residue: "A byproduct of metalworking.",
  durable_hardware: "Metal fittings for long-lasting construction.",
  street_drain_fitting: "A fitting for carrying runoff away from streets.",
  message_satchel: "A carrier for courier messages.",
  lever_assembly: "A mechanism for lifting loads.",
  plan_template: "A reusable reference for laying out a project.",
  herd_feed_mix: "Feed prepared for livestock.",
  tree_nursery_stock: "Young trees raised for planting.",
  reinforced_leather: "Strengthened hide for heavy use.",
  glazed_vessel: "A ceramic container with a sealed surface.",
  commercial_cargo_vessel: "Carries freight between water terminals.",
  motorized_cargo_vessel: "Carries freight between water terminals.",
  passenger_coach: "Carries passengers between coach stations.",
  printed_manual: "Reference material for study.",
  printed_book: "Reference material for study.",
  modern_research_reference: "Reference material for study.",
  travel_guide: "A reference for planning transport routes.",
  multimodal_route_plan: "A reference for planning transport routes.",
  cooperative_charter: "Records the terms of a cooperative.",
  contribution_record: "A record of financial activity.",
  digital_account_record: "A record of financial activity.",
  motion_study_kit: "Equipment for measuring work processes.",
  graded_aggregate: "Sorted stone for construction.",
  steam_locomotive: "Pulls rolling stock along connected rail lines.",
  passenger_rail_carriage: "Provides passenger seating for a train.",
  worker_amenity_supply: "Supplies for worker rest areas.",
  water_quality_record: "Records the results of water checks.",
  household_refrigerator: "A household appliance for keeping food cold.",
  preventive_care_record: "Documents care provided to residents.",
  assistance_case_record: "Documents care provided to residents.",
  reclaimed_water_lot: "A batch of treated water for reuse.",
  refrigerated_freight_vehicle: "Carries perishable goods under refrigeration.",
  herd_welfare_record: "Documents animal care.",
  electric_car: "A passenger vehicle that needs charging before travel.",
  electric_bus: "A passenger vehicle that needs charging before travel.",
  electric_train: "A passenger vehicle that needs charging before travel.",
  civilian_passenger_aircraft: "Carries travelers between airport terminals.",
  civilian_cargo_aircraft: "Moves freight between airport terminals.",
  district_feedback_report:
    "Summarizes residents' concerns for local planning.",
  data_storage_module: "A component for storing digital records.",
  environmental_observation_record: "Records measurements of local conditions.",
  utility_demand_report: "Summarizes the demand on utility networks.",

  raw_stone:
    "Gather two stones. Study Stone Selection with one and shape the other into a stone blank.",
  stone_blank: "A shaped piece of stone for making early tools.",
  branch: "Collect fallen wood to make early tools and build camp structures.",
  water:
    "Drink from Pack to restore 50 water. Store extra portions for settlers.",
  wild_food: "Eat from Pack to restore 50 food, or cook it at a campfire.",
  plant_fiber: "Twist into twine or use it to build a communal ration point.",
  tinder_bundle: "A bundle of dry material for starting a fire.",
  tracking_marker:
    "Marks animal tracks. Tap a tree and choose Track wildlife to record evidence.",
  hide_scraps: "Small offcuts left over from preparing hides.",
  reclaimed_material: "Salvage recovered from dismantled structures.",
  welcome_kit: "A set of supplies prepared for new arrivals.",
  shared_meal_supply: "Food portions packed for a shared meal.",
  observation_note: "Records what you learned from inspecting a resource.",
  improved_grip: "A fitting for a tool handle.",
  drag_sled: "A hauling frame for moving heavy materials.",
  transfer_ticket: "Used for a passenger trip by bus.",
  cargo_manifest: "Required to dispatch a freight shipment.",
};
export function itemUse(id: string) {
  const item = items[id];
  if (!item) return "";
  if (supplies[id]) return supplies[id];
  if (item.food)
    return "Eat from Pack to restore " + Math.ceil(item.food / 500) + " food.";
  const tool = equipment.get(id),
    uses = material.get(id),
    source = made.get(id);
  if (tool)
    return (
      (item.slot ? "Equip in Pack for " : "Required for ") +
      examples(tool) +
      "."
    );
  if (
    item.slot ||
    ["forager_pouch", "carrying_pouch", "back_basket"].includes(id)
  )
    return (
      "Equip from Pack in the " +
      (item.slot ?? "accessory").replaceAll("_", " ") +
      " slot."
    );
  if (uses) return "Used for " + examples(uses) + ".";
  if (source) return "Obtained through " + examples(source) + ".";
  return "Carry up to " + item.stack + " per pack slot.";
}

const places: Record<string, string> = {
  wash_area: "Provides space to wash clothing and supplies.",
  public_bath_laundry: "Provides space to wash clothing and supplies.",
  pasture: "Provides grazing space for livestock.",
  managed_pasture: "Provides grazing space for livestock.",
  village_community_hall: "A meeting space for village decisions.",
  public_hall: "A meeting space for village decisions.",
  water_observation_shelter: "A sheltered spot to monitor water supplies.",
  infirmary: "Organizes care for sick residents.",
  home_care_service_center: "Organizes care for sick residents.",
  sluice: "Controls the flow of water into a channel.",
  multiroom_home:
    "Houses several people. Place sleeping mats nearby for new arrivals.",
  market_plaza: "A local meeting point for trade.",
  exchange_office: "A local meeting point for trade.",
  boat_landing: "A loading point for goods traveling by water.",
  river_dock: "A loading point for goods traveling by water.",
  trading_port: "A loading point for goods traveling by water.",
  record_office: "Keeps records for the settlement.",
  festival_ground: "Sets aside public space for residents to gather.",
  public_square: "Sets aside public space for residents to gather.",
  civic_square: "Sets aside public space for residents to gather.",
  courtyard: "Sets aside public space for residents to gather.",
  municipal_park: "Sets aside public space for residents to gather.",
  water_channel: "Carries water from a supply point toward the settlement.",
  aqueduct: "Carries water from a supply point toward the settlement.",
  aqueduct_upgrade: "Carries water from a supply point toward the settlement.",
  industrial_water_main:
    "Carries water from a supply point toward the settlement.",
  drainage_segment: "Carries wastewater away from occupied areas.",
  sewer_network: "Carries wastewater away from occupied areas.",
  food_inspection_station: "Provides a work site for checking food quality.",
  irrigation_network: "Supplies water to cultivated land.",
  water_powered_irrigation: "Supplies water to cultivated land.",
  pumped_irrigation_station: "Supplies water to cultivated land.",
  farm_pumping_station: "Supplies water to cultivated land.",
  breeding_pen: "Houses animals kept for breeding.",
  processing_yard: "Provides working space for processing materials.",
  retaining_wall: "Marks the supported edge of a slope.",
  terrace: "Sets aside a level planting area on a slope.",
  loading_hoist_station: "Provides lifting equipment for heavy loads.",
  wagon_depot: "A staging point for wagons and their cargo.",
  courier_post: "A relay point for messages between settlements.",
  municipal_firebreak: "Leaves a gap between districts to separate buildings.",
  protective_wall: "Blocks movement across the perimeter.",
  watchtower: "Marks a lookout position on the settlement perimeter.",
  protective_gate: "Provides a controlled entrance through a wall.",
  mechanical_fitting_station: "A work site for fitting mechanical parts.",
  canal: "Extends a water transport route.",
  canal_extension: "Extends a water transport route.",
  canal_lock: "Connects stretches of canal at different levels.",
  large_canal_lock: "Connects stretches of canal at different levels.",
  coach_station: "A boarding point for passenger coaches.",
  workshop_district: "Reserves space for a group of workshops.",
  street_lantern: "Provides lighting along settlement streets.",
  street_light_network: "Provides lighting along settlement streets.",
  optical_observation_laboratory: "A research site for optical measurements.",
  livestock_service_center: "Provides a site for herd care.",
  modern_animal_care_center: "Provides a site for herd care.",
  utility_corridor: "Reserves a shared route for utility lines.",
  modern_utility_corridor: "Reserves a shared route for utility lines.",
  rail_yard: "A staging area for trains and rail equipment.",
  factory: "Provides a production site for industrial machinery.",
  railway_track: "Connect stations and sheds with an unbroken line of track.",
  passenger_railway_station: "A boarding point for passenger trains.",
  worker_canteen: "A meal service area for workers.",
  steam_engineering_station: "Provides mechanical power for industrial work.",
  power_station: "Generates electricity for the distribution network.",
  distribution_station:
    "Routes electricity between generators and local consumers.",
  grid_substation: "Routes electricity between generators and local consumers.",
  modern_grid_hub: "Routes electricity between generators and local consumers.",
  power_line: "Connects power sources and buildings to the grid.",
  industrial_quality_laboratory: "A testing site for manufactured goods.",
  heating_service: "Supplies heat to connected buildings.",
  heating_distribution_segment: "Supplies heat to connected buildings.",
  farm_equipment_garage: "A base for machinery used in farm work.",
  agricultural_machinery_station: "A base for machinery used in farm work.",
  rural_electrical_station: "Provides a local power connection for farms.",
  fuel_depot: "A supply point for vehicle fuel.",
  municipal_utility_hub: "Coordinates utility services across the settlement.",
  utility_control_hub: "Coordinates utility services across the settlement.",
  efficient_utility_upgrade:
    "Coordinates utility services across the settlement.",
  airfield: "Place near a hangar to support flights.",
  bus_rail_passenger_terminal:
    "Provides a boarding point for public transport.",
  electric_transit_station: "Provides a boarding point for public transport.",
  accessible_transit_interchange:
    "Provides a boarding point for public transport.",
  accessible_transit_stop: "Provides a boarding point for public transport.",
  distribution_office: "Coordinates local deliveries.",
  telephone_exchange: "Connects buildings for telephone service.",
  telephone_line: "Connects buildings for telephone service.",
  weather_station: "A site for monitoring local weather conditions.",
  signalized_intersection: "Marks a controlled crossing between motor routes.",
  farm_monitoring_station: "A site for tracking field conditions.",
  stationary_storage_station: "Holds electricity for later use.",
  high_rise_commercial: "Provides space for businesses in a small footprint.",
  flood_protection_section: "Marks a barrier along the edge of a flood zone.",
  resilient_public_works_center:
    "A base for maintaining essential public infrastructure.",
  charging_depot: "Recharge electric vehicles here before dispatch.",
  modern_airport_terminal:
    "A departure and arrival point for civilian aircraft.",
  computing_laboratory: "A work site for computer-based research.",
  communications_tower: "Extends data connections between buildings.",
  data_network_segment: "Extends data connections between buildings.",
  environmental_monitoring_center:
    "A site for reviewing environmental conditions.",
  utility_monitoring_station: "A site for tracking demand for local utilities.",

  camp_work_area:
    "Stand within three tiles to study shelters, camp storage and cooking.",
  campfire: "Cook wild food or meat here. Tap the fire and choose Craft.",
  cooking_hearth: "Use Craft here to prepare broth and roasts.",
  experimental_garden:
    "Plant a trial crop here. Tend it on growing days, then harvest it.",
  hide_drying_rack: "Turn raw hides into prepared hide for crafting.",
  lean_to:
    "Sleep nearby for sheltered rest. Add a mat for each person who will live here.",
  rest_mat:
    "Place near a home to add a sleeping place. Your founder needs the first mat.",
  sleeping_mat: "Place near a home to give one person a sleeping place.",
  camp_site:
    "Marks the center of your camp. Build a lean-to nearby for shelter.",
  fence: "Blocks movement. Leave an opening for a gate.",
  simple_gate: "Creates a walkable entrance through a fence.",
  marked_footpath: "Marks a walkable route through camp.",
  shore_landing: "Marks a shore access point for water travel.",
  meeting_camp: "Sets aside a meeting place for the camp.",
  gathering_area: "Marks a common area for residents to meet.",
  observation_point: "Marks a place to survey the surroundings.",
  teaching_circle: "Reserves a place for group learning.",
  wild_plant_stewardship:
    "Use the Build tab nearby to gather from tended plants.",
  runoff_trench: "Marks a channel for runoff around camp.",
  camp_firebreak: "Sets aside a clear strip between camp structures.",
  council_gathering_area: "Marks a meeting place for community decisions.",
  communal_ration_point:
    "Supplies food and water to up to four people. Transfer supplies in Stores.",
  covered_stockpile:
    "Move spare supplies out of your pack. Open Stores within three tiles.",
  covered_route_cache:
    "Leave supplies along a route and retrieve them through Stores.",
  field_channel:
    "Place within two tiles of a field to halve manual tending time.",
  solar_generation_station: "Generate power from sunlight for the local grid.",
  wind_generation_station: "Collect wind power in the Digital tab.",
  network_exchange: "Connect nearby devices to the data network.",
};
const service = new Map(
  data.services.map((s) => [s.facility_id, s.category.replaceAll("_", " ")]),
);
export function buildingUse(id: string) {
  const cap = data.stores[id as keyof typeof data.stores];
  const jobsHere = work.get(id);
  const role = service.get(id);
  const description =
    places[id] ??
    (jobsHere
      ? "Work here on " + examples(jobsHere) + "."
      : role
        ? "Provides " + role + " services for residents."
        : cap
          ? "Use Stores to transfer goods within three tiles."
          : "");
  if (cap)
    return (
      description +
      " Holds up to " +
      cap.mass_g / 1000 +
      " kg in " +
      cap.slot_limit +
      " slots."
    );
  if (description) return description;
  if (
    /house|dwelling|housing|residential|apartment|assisted_living|mixed_use/.test(
      id,
    )
  )
    return "Houses residents. Place sleeping mats nearby to make room for arrivals.";
  if (/road|bridge|prepared_path/.test(id))
    return "Connects destinations along a travel route.";
  if (/reservoir|cistern/.test(id))
    return "Holds a reserve of water for the settlement.";
  if (/foundation/.test(id)) return "Provides a base for construction.";
  if (/school|teaching|training|library|reading_room/.test(id))
    return "A place for residents to learn and study.";
  return "";
}
