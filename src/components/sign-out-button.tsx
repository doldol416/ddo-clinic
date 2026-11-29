import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="outline" size="lg" className="w-full text-foreground">
        Log out
      </Button>
    </form>
  );
}
