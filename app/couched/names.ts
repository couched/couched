export const firstName = (name: string) => name.split(" ")[0] ?? name;
export const initialOf = (name: string) => (name.trim()[0] ?? "?").toUpperCase();
