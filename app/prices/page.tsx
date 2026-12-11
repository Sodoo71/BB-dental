import { redirect } from "next/navigation";

/** The public site shows services without prices; old links go to the services section. */
export default function PricesPage() {
  redirect("/#services");
}
