import { processFile } from "./src/parsers/asr_parser/index.ts";
const r = await processFile("files/sabre_asr/sabre_kp_asr_20240102_3333.txt");
console.log("Tickets:", r.tickets.length, "Quarantined:", r.quarantineEntries.length);
// console.log("Summary:", JSON.stringify(r.summary, null, 2));

// for (const t of r.tickets) {
//     console.log(t.accounting?.passengerName,"\n")
// }
console.log(`${JSON.stringify(r.tickets[0])}`)