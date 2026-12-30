import "@/couched/fonts";
import AdminPage from "@/admin/AdminPage";

import adminStyles from "@/admin/admin.css?url";
import stylesheet from "@/couched/couched.css?url";

export const links = () => [
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: adminStyles },
];

export const meta = () => [{ title: "Couched: admin" }, { name: "robots", content: "noindex" }];

export default function Admin() {
  return <AdminPage />;
}
