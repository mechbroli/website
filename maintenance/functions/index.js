const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { onSchedule } = require("firebase-functions/v2/scheduler");

initializeApp();

const retention = 48 * 60 * 60 * 1000;
const claimLifetime = 15 * 60 * 1000;

exports.purgeIdleGameNightRooms = onSchedule(
  { schedule: "every 3 hours", timeoutSeconds: 120, region: "asia-southeast1" },
  async () => {
    const database = getDatabase();
    const now = Date.now();
    const cutoff = now - retention;
    const rooms = await database.ref("gameNightRooms").orderByChild("lastActiveAt").startAt(1).endAt(cutoff).limitToFirst(100).get();
    const codes = [];
    rooms.forEach((snapshot) => { codes.push(snapshot.key); });
    for (const code of codes) {
      const roomPath = `gameNightRooms/${code}`;
      const claimed = await database.ref(roomPath).transaction((room) => {
        if (!room || !room.lastActiveAt || room.lastActiveAt > cutoff || room.cleanupClaim > now - claimLifetime) return;
        room.cleanupClaim = now;
        return room;
      });
      if (claimed.committed) {
        await database.ref().update({ [roomPath]: null, [`gameNightGuests/${code}`]: null });
      }
    }
  }
);
