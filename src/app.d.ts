declare const __APP__: {
  role: "air" | "stay" | "hub" | "inspector";
  sites: Record<"air" | "stay" | "hub" | "inspector", string>;
  brand: string;
};
interface Window {
  waymeshState: () => object;
  waymeshHub: string;
  waymeshPrepare: (s: string) => object;
}
declare module "*.css";
