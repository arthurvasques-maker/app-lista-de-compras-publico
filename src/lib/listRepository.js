import { ref, get, set } from "firebase/database";
import { listMetaPath } from "./dbPaths";

export async function checkListExists(database, listId) {
  const snapshot = await get(ref(database, `${listMetaPath(listId)}/criadoEm`));
  return snapshot.exists();
}

export async function markListAsCreated(database, listId) {
  const criadoEmRef = ref(database, `${listMetaPath(listId)}/criadoEm`);
  const snapshot = await get(criadoEmRef);
  if (snapshot.exists()) return;
  await set(criadoEmRef, Date.now());
}
