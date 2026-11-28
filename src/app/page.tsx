import Image from "next/image";
import { Button } from "@/components/ui/button";

// Temporary preview page — replaced in Task 7.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <Image src="/logo.png" alt="DDO Healthcare Clinic logo" width={96} height={96} priority />
      <h1 className="text-3xl font-bold">DDO Healthcare Clinic</h1>
      <Button>Test button</Button>
    </main>
  );
}
