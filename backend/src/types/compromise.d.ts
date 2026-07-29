declare module "compromise" {
  interface CompromiseDoc {
    people(): { out(format: string): string[] };
    organizations(): { out(format: string): string[] };
    places(): { out(format: string): string[] };
  }
  function nlp(text: string): CompromiseDoc;
  export default nlp;
}
