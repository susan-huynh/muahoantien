import { getCustomer } from "@/lib/auth";
import { Converter } from "./converter";

export const dynamic = "force-dynamic";

export default async function Home() {
  const customer = await getCustomer();
  return <Converter signedIn={Boolean(customer)} />;
}
