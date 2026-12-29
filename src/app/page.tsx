import { getCustomer, loginOptions } from "@/lib/auth";
import { Converter } from "./converter";

export const dynamic = "force-dynamic";

export default async function Home() {
  const customer = await getCustomer();
  const shopeeEnabled = Boolean(process.env.NEXTAUTH_SECRET?.trim());
  return <Converter shopeeEnabled={shopeeEnabled} options={loginOptions} signedIn={Boolean(customer)} />;
}
