import { getAppMode } from "@/lib/env";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return <LoginForm appMode={getAppMode()} />;
}
