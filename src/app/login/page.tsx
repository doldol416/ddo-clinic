import Image from "next/image";
import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · DDO Healthcare Clinic" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-secondary p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <Image src="/logo.png" alt="DDO Healthcare Clinic logo" width={80} height={80} className="mx-auto" priority />
          <CardTitle className="font-heading text-2xl">DDO Healthcare Clinic</CardTitle>
          <CardDescription className="text-lg">Log in to continue</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
