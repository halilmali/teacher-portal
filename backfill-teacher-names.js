/**
 * Backfill teacherName for existing classes
 * 
 * One-time migration script that queries all class documents missing `teacherName`,
 * looks up each teacher's display name from Firebase Auth, and updates the documents.
 *
 * USAGE:
 *   1. Install dependencies:   npm install firebase-admin
 *   2. Get your service account key:
 *      - Go to Firebase Console → Project Settings → Service Accounts
 *      - Click "Generate New Private Key" → save as service-account-key.json
 *   3. Run the script:         node backfill-teacher-names.js
 */

import admin from "firebase-admin";
import { readFileSync } from "fs";

// Load service account credentials
const serviceAccount = JSON.parse(
  readFileSync("./service-account-key.json", "utf8")
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const auth = admin.auth();

async function backfillTeacherNames() {
  console.log("🔍 Querying all classes...\n");

  const classesRef = db.collection("classes");
  const snapshot = await classesRef.get();

  if (snapshot.empty) {
    console.log("No classes found.");
    return;
  }

  // Group classes by teacherEmail, only those missing teacherName
  const byEmail = new Map(); // email → { name, classIds[] }

  snapshot.forEach((doc) => {
    const data = doc.data();
    if (!data.teacherEmail) return;
    if (data.teacherName) return; // already has a name

    if (!byEmail.has(data.teacherEmail)) {
      byEmail.set(data.teacherEmail, {
        name: null,
        classIds: [],
      });
    }
    byEmail.get(data.teacherEmail).classIds.push(doc.id);
  });

  if (byEmail.size === 0) {
    console.log("✅ All classes already have teacherName set. Nothing to do.");
    return;
  }

  console.log(
    `Found ${byEmail.size} teacher(s) with classes missing teacherName:\n`
  );

  for (const [email, entry] of byEmail) {
    console.log(`  ${email} → ${entry.classIds.length} class(es)`);
  }

  console.log("\n📋 Looking up display names from Firebase Auth...\n");

  let updatedCount = 0;
  let lookupFailures = 0;

  for (const [email, entry] of byEmail) {
    let displayName = null;

    try {
      const userRecord = await auth.getUserByEmail(email);
      displayName = userRecord.displayName || null;
    } catch (err) {
      // User not found in Firebase Auth — this is common if the user
      // was added via email/password or is from a different provider
      lookupFailures++;
      console.warn(`  ⚠️  Could not look up: ${email} (${err.code || err.message})`);
    }

    if (displayName) {
      console.log(`  ✅ ${email} → "${displayName}"`);
    } else {
      console.log(`  ⏭️  ${email} → no display name found, leaving as-is`);
    }

    // Update all classes for this teacher with the found name (or empty string)
    const batch = db.batch();
    for (const classId of entry.classIds) {
      const ref = classesRef.doc(classId);
      batch.update(ref, { teacherName: displayName || "" });
    }
    await batch.commit();
    updatedCount += entry.classIds.length;
  }

  console.log("\n✅ Migration complete!");
  console.log(`   - ${updatedCount} class(es) updated`);
  console.log(`   - ${lookupFailures} teacher(s) could not be looked up in Firebase Auth`);
  console.log(`   - ${byEmail.size - lookupFailures} teacher(s) got a display name`);

  if (lookupFailures > 0) {
    console.log(
      "\n💡 Tip: If some teachers are missing display names, they may need"
    );
    console.log(
      "   to sign in at least once to create their Firebase Auth profile,"
    );
    console.log(
      "   or you can manually set display names in Firebase Console → Authentication."
    );
  }
}

backfillTeacherNames().catch((err) => {
  console.error("\n❌ Migration failed:", err);
  process.exit(1);
});
