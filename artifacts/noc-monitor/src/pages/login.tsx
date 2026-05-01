import { useState } from "react";
import { Activity, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/contexts/auth";
import { useT } from "@/i18n/LanguageProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageToggle } from "@/components/language-toggle";

export default function LoginPage() {
  const { login, setup, setupRequired } = useAuth();
  const { t, dir } = useT();

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    username: "",
    password: "",
    confirmPassword: "",
  });
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = setupRequired === true;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (isSetup) {
      if (form.password !== form.confirmPassword) {
        setError(t("profile.passwordMismatch"));
        setLoading(false);
        return;
      }
      const { ok, error: err } = await setup({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        username: form.username,
        password: form.password,
      });
      if (!ok) setError(err ?? t("auth.loginError"));
    } else {
      const { ok, error: err } = await login(form.username, form.password);
      if (!ok) setError(err ?? t("auth.loginError"));
    }

    setLoading(false);
  }

  function handleChange(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (error) setError(null);
  }

  return (
    <div
      className="min-h-screen bg-background flex items-center justify-center p-4"
      dir={dir}
    >
      <div className="w-full max-w-md space-y-4">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <Activity className="h-8 w-8 text-primary" />
          <span className="text-2xl font-bold tracking-tight">{t("brand.title")}</span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{isSetup ? t("auth.setup.title") : t("auth.login.title")}</CardTitle>
            <CardDescription>
              {isSetup ? t("auth.setup.subtitle") : t("auth.login.subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isSetup && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="firstName">{t("auth.firstName")}</Label>
                      <Input
                        id="firstName"
                        value={form.firstName}
                        onChange={(e) => handleChange("firstName", e.target.value)}
                        required
                        autoComplete="given-name"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lastName">{t("auth.lastName")}</Label>
                      <Input
                        id="lastName"
                        value={form.lastName}
                        onChange={(e) => handleChange("lastName", e.target.value)}
                        required
                        autoComplete="family-name"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">{t("auth.email")}</Label>
                    <Input
                      id="email"
                      type="email"
                      value={form.email}
                      onChange={(e) => handleChange("email", e.target.value)}
                      required
                      autoComplete="email"
                      dir="ltr"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="username">
                  {isSetup ? t("auth.username") : t("auth.usernameOrEmail")}
                </Label>
                <Input
                  id="username"
                  value={form.username}
                  onChange={(e) => handleChange("username", e.target.value)}
                  required
                  autoComplete={isSetup ? "username" : "username email"}
                  dir="ltr"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPwd ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => handleChange("password", e.target.value)}
                    required
                    autoComplete={isSetup ? "new-password" : "current-password"}
                    dir="ltr"
                    className="pe-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">{t("profile.confirmPassword")}</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={form.confirmPassword}
                    onChange={(e) => handleChange("confirmPassword", e.target.value)}
                    required
                    autoComplete="new-password"
                    dir="ltr"
                  />
                </div>
              )}

              {error && (
                <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading
                  ? isSetup ? t("auth.setup.submitting") : t("auth.login.submitting")
                  : isSetup ? t("auth.setup.submit") : t("auth.login.submit")}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="flex justify-center">
          <LanguageToggle compact={false} />
        </div>
      </div>
    </div>
  );
}
