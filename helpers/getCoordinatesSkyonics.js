const fs = require("fs");
const csv = require("csv-parser");
const path = require("path");

async function getCoordinatesByDays() {
  return new Promise((resolve, reject) => {
    const result = {};
    let index = 1;

    const ctFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });

    fs.createReadStream(`analysisview.csv`)
      .pipe(csv())
      .on("data", (row) => {
        index++;

        if (row.MessageReason !== "ON_PERIODIC") return;

        const lon = parseFloat(row.Longitude);
        const lat = parseFloat(row.Latitude);
        const milis = Number(row.PacketTimeStamp) * 1000;

        if (!milis || isNaN(lon) || isNaN(lat)) return;

        const dateObj = new Date(milis);
        if (isNaN(dateObj)) return;

        const dayKey = ctFormatter.format(dateObj); // CT dan

        if (!result[dayKey]) {
          result[dayKey] = [];
          result[dayKey].index = index;
        }

        result[dayKey].push([lon, lat]);
      })
      .on("end", () => resolve(result))
      .on("error", reject);
  });
}

module.exports = { getCoordinatesByDays };
