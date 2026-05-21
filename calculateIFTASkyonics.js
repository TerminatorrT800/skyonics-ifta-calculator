const fs = require("fs");
const turf = require("@turf/turf");

const { askQuestion } = require("./helpers/askQuestion.js");
const { getCoordinatesByDays } = require("./helpers/getCoordinatesSkyonics.js");

const statesGeoJSON = JSON.parse(
  fs.readFileSync("./data/us-states.json", "utf8")
);

const US_STATES = {
  "ALABAMA": { code: "AL", name: "ALABAMA" },
  "ALASKA": { code: "AK", name: "ALASKA" },
  "ARIZONA": { code: "AZ", name: "ARIZONA" },
  "ARKANSAS": { code: "AR", name: "ARKANSAS" },
  "CALIFORNIA": { code: "CA", name: "CALIFORNIA" },
  "COLORADO": { code: "CO", name: "COLORADO" },
  "CONNECTICUT": { code: "CT", name: "CONNECTICUT" },
  "DELAWARE": { code: "DE", name: "DELAWARE" },
  "FLORIDA": { code: "FL", name: "FLORIDA" },
  "GEORGIA": { code: "GA", name: "GEORGIA" },
  "HAWAII": { code: "HI", name: "HAWAII" },
  "IDAHO": { code: "ID", name: "IDAHO" },
  "ILLINOIS": { code: "IL", name: "ILLINOIS" },
  "INDIANA": { code: "IN", name: "INDIANA" },
  "IOWA": { code: "IA", name: "IOWA" },
  "KANSAS": { code: "KS", name: "KANSAS" },
  "KENTUCKY": { code: "KY", name: "KENTUCKY" },
  "LOUISIANA": { code: "LA", name: "LOUISIANA" },
  "MAINE": { code: "ME", name: "MAINE" },
  "MARYLAND": { code: "MD", name: "MARYLAND" },
  "MASSACHUSETTS": { code: "MA", name: "MASSACHUSETTS" },
  "MICHIGAN": { code: "MI", name: "MICHIGAN" },
  "MINNESOTA": { code: "MN", name: "MINNESOTA" },
  "MISSISSIPPI": { code: "MS", name: "MISSISSIPPI" },
  "MISSOURI": { code: "MO", name: "MISSOURI" },
  "MONTANA": { code: "MT", name: "MONTANA" },
  "NEBRASKA": { code: "NE", name: "NEBRASKA" },
  "NEVADA": { code: "NV", name: "NEVADA" },
  "NEW_HAMPSHIRE": { code: "NH", name: "NEW_HAMPSHIRE" },
  "NEW_JERSEY": { code: "NJ", name: "NEW_JERSEY" },
  "NEW_MEXICO": { code: "NM", name: "NEW_MEXICO" },
  "NEW_YORK": { code: "NY", name: "NEW_YORK" },
  "NORTH_CAROLINA": { code: "NC", name: "NORTH_CAROLINA" },
  "NORTH_DAKOTA": { code: "ND", name: "NORTH_DAKOTA" },
  "OHIO": { code: "OH", name: "OHIO" },
  "OKLAHOMA": { code: "OK", name: "OKLAHOMA" },
  "OREGON": { code: "OR", name: "OREGON" },
  "PENNSYLVANIA": { code: "PA", name: "PENNSYLVANIA" },
  "RHODE_ISLAND": { code: "RI", name: "RHODE_ISLAND" },
  "SOUTH_CAROLINA": { code: "SC", name: "SOUTH_CAROLINA" },
  "SOUTH_DAKOTA": { code: "SD", name: "SOUTH_DAKOTA" },
  "TENNESSEE": { code: "TN", name: "TENNESSEE" },
  "TEXAS": { code: "TX", name: "TEXAS" },
  "UTAH": { code: "UT", name: "UTAH" },
  "VERMONT": { code: "VT", name: "VERMONT" },
  "VIRGINIA": { code: "VA", name: "VIRGINIA" },
  "WASHINGTON": { code: "WA", name: "WASHINGTON" },
  "WEST_VIRGINIA": { code: "WV", name: "WEST_VIRGINIA" },
  "WISCONSIN": { code: "WI", name: "WISCONSIN" },
  "WYOMING": { code: "WY", name: "WYOMING" },
  "DISTRICT_OF_COLUMBIA": { code: "DC", name: "DISTRICT_OF_COLUMBIA" }
};


async function getStateForPoint(lon, lat) {
  const point = turf.point([lon, lat]);

  for (const feature of statesGeoJSON.features) {
    if (turf.booleanPointInPolygon(point, feature)) {
      return feature.properties.postal || feature.properties.name;
    }
  }

  return null;
}

async function distance(lon1, lat1, lon2, lat2) {
  const from = turf.point([lon1, lat1]);
  const to = turf.point([lon2, lat2]);
  return turf.distance(from, to, { units: "miles" });
}

async function writeSQLquery(data, vehicle_id) {
  let string = 'INSERT INTO mileage_report_summary_static (dateMidnight, distance, start, end, issue, powerCut, state, vehicle_id) VALUES\n';
  Object.values(data).forEach((el, index) => {
    Object.entries(el.ifta).forEach(state => {
      if (state[0] != 'US_XX_UNKNOWN') {
        string += `(${el.meta.dateMidnight}, `;
        string += `${parseInt(state[1]*1.03, 10)}, `;
        string += `${el.meta.start}, `;
        string += `${el.meta.end}, `;
        string += `0, 0, `;
        string += `'${state[0]}', `;
        string += `${vehicle_id}),\n`
      }
    })
  });
  string = string.substring(0, string.length - 2)
  string += ';';
  console.log(string);

}
async function calculateIFTA() {

  let gpsPoints = await getCoordinatesByDays();

  const distanceByState = {};
  let totalDistance = 0;

  for (const day of Object.keys(gpsPoints)) {
    distanceByState[day] = {
      ifta: {},
      meta: {
        dateMidnight: Date.parse(day + 'T00:00:00Z'),
        start: Date.parse(day + 'T18:00:00Z'),
        end: Date.parse(day + 'T19:00:00Z')
      }
    };
    for (let i = 1; i < gpsPoints[day].length; i++) {
      const [lon1, lat1] = gpsPoints[day][i - 1];
      const [lon2, lat2] = gpsPoints[day][i];

      const dist = await distance(lon1, lat1, lon2, lat2);
      const state = (await getStateForPoint(lon2, lat2)) || "UNKNOWN";

      const normalizedState = state.trim().toUpperCase().replace(/\s+/g, '_');

      const finalState = `US_${US_STATES[normalizedState]?.code || 'XX'}_${US_STATES[normalizedState]?.name || 'UNKNOWN'}`;


      if (!distanceByState[day].ifta[finalState]) { distanceByState[day].ifta[finalState] = 0; }
      distanceByState[day].ifta[finalState] += Math.round(dist * 100)
      totalDistance += Math.round(dist * 100);
    }
    for (const state in distanceByState[day].ifta) {
      distanceByState[day].ifta[state] /= 100;
    }

  }
  totalDistance /= 100;
  console.log("Total distance: ", totalDistance, "\n");
  return distanceByState;
};

async function main() {
  const iftaData = await calculateIFTA();
  let vehicle_id = await askQuestion("Unesite vehicle_id iz baze za SQL upit: ");
  await writeSQLquery(iftaData, vehicle_id);
  fs.writeFileSync('./calculatedIFTA.json', JSON.stringify(iftaData, null, 2));
}


main()
