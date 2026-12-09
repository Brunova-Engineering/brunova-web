import { notFound } from "next/navigation"
import { C6Preview } from "@/components/acquisition/c6-preview"

export const dynamic = "force-dynamic"
export const metadata = { title: "Vista local · Centro de control", robots: { index: false, follow: false } }

export default function Page() {
  if (process.env.LOCAL_C6_PREVIEW_ENABLED !== "true") notFound()
  return <C6Preview />
}
