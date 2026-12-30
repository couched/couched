import "@/couched/fonts";
import DataPage from "@/admin/DataPage";

import adminStyles from "@/admin/admin.css?url";
import stylesheet from "@/couched/couched.css?url";

export const links = () => [
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: adminStyles },
];

export const meta = () => [{ title: "Couched: data" }, { name: "robots", content: "noindex" }];

export default function Data() {
  return <DataPage />;
}
