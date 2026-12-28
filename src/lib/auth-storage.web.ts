// Web: nettleserens egen localStorage. (expo-sqlite krever wasm og spesielle HTTP-headere på web.)
export const authStorage = globalThis.localStorage;
