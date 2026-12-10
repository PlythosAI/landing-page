import Landing from "@/components/Landing";

export default function Home() {
  return <Landing year={new Date().getFullYear()} />;
}
