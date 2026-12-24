import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { Button, Card, Input } from "../../components/ui/Primitives";

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { setSession, addToast } = useAppStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (challengeToken) {
        const data = await apiRequest("/api/v1/auth/2fa/login-verify/", {
          method: "POST",
          body: { challenge_token: challengeToken, code: totpCode.trim() },
          skipAuth: true,
        });
        setSession(data.user, data.tokens, data.workspaces || []);
        addToast("2FA verified. Welcome back to Anvaya.", "success");
        navigate(data.user?.is_superuser ? "/superadmin" : "/app");
        return;
      }

      const data = await apiRequest("/api/v1/auth/login/", {
        method: "POST",
        body: { email, password },
        skipAuth: true,
      });
      if (data.requires_2fa && data.challenge_token) {
        setChallengeToken(data.challenge_token);
        setLoading(false);
        return;
      }
      setSession(data.user, data.tokens, data.workspaces || []);
      addToast("Welcome back to Anvaya.", "success");
      navigate(data.user?.is_superuser ? "/superadmin" : "/app");
    } catch (err: any) {
      setError(err.message || "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-6">
          <div className="text-lg font-semibold tracking-tight">Sign in to anvaya.</div>
          <p className="text-xs text-zinc-500 mt-1">
            {challengeToken
              ? "Enter your 6-digit authenticator code or a single-use recovery code."
              : "Enter your credentials to access your workspace."}
          </p>
        </div>
        {error && (
          <div className="mb-4 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {!challengeToken ? (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">Email</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Password</label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-medium mb-1">2FA Code or Recovery Code</label>
              <Input
                type="text"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456 or ABCD-1234"
              />
            </div>
          )}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Verifying..." : challengeToken ? "Verify 2FA & Sign in" : "Sign in"}
          </Button>
          {challengeToken && (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setChallengeToken(null);
                setTotpCode("");
                setError("");
              }}
            >
              Back to credentials
            </Button>
          )}
        </form>
        <div className="mt-5 flex items-center justify-between text-xs text-zinc-500">
          <Link to="/forgot-password" className="hover:underline">
            Forgot password?
          </Link>
          <Link to="/register" className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">
            Create account
          </Link>
        </div>
      </Card>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { setSession, addToast } = useAppStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest("/api/v1/auth/register/", {
        method: "POST",
        body: { email, password, full_name: fullName, organization_name: orgName },
        skipAuth: true,
      });
      setSession(data.user, data.tokens, data.workspaces || []);
      addToast("Workspace created! Welcome to Anvaya.", "success");
      navigate("/app");
    } catch (err: any) {
      setError(err.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-6">
          <div className="text-lg font-semibold tracking-tight">Create your anvaya. account</div>
          <p className="text-xs text-zinc-500 mt-1">Starts on Anvaya Free (₹0 forever). No card required.</p>
        </div>
        {error && (
          <div className="mb-4 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Suman M" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Organization / Workspace Name</label>
            <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Optional" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Work Email</label>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password (8+ characters)</label>
            <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Strong password" />
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Creating workspace..." : "Create Free Account"}
          </Button>
        </form>
        <div className="mt-5 text-center text-xs text-zinc-500">
          Already have an account?{" "}
          <Link to="/login" className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">
            Sign in
          </Link>
        </div>
      </Card>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/api/v1/auth/password-reset/", { method: "POST", body: { email }, skipAuth: true });
    setSent(true);
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold">Password Recovery</h1>
        {sent ? (
          <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">
            If an account exists for <strong>{email}</strong>, recovery instructions have been issued.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            <Button type="submit" className="w-full">
              Send Recovery Link
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
};

export const AcceptInvitePage: React.FC = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, initAuth, addToast } = useAppStore();
  const [statusMsg, setStatusMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const accept = async () => {
    if (!token) return;
    setLoading(true);
    setStatusMsg("");
    try {
      const res = await apiRequest(`/api/v1/auth/invitations/${token}/accept/`, { method: "POST" });
      addToast(res.detail || "Invitation accepted!", "success");
      await initAuth();
      navigate("/app/team");
    } catch (e: any) {
      setStatusMsg(e.message || "Could not accept invitation.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-sm p-6 space-y-4 text-xs">
        <h1 className="text-lg font-semibold">Workspace Invitation</h1>
        {!user ? (
          <div className="space-y-3">
            <p className="text-zinc-500">
              Sign in or register with the invited email address to accept this workspace invitation.
            </p>
            <div className="flex gap-2">
              <Link to="/login" className="flex-1">
                <Button className="w-full">Sign In</Button>
              </Link>
              <Link to="/register" className="flex-1">
                <Button variant="secondary" className="w-full">Register</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-zinc-500">
              Signed in as <strong>{user.email}</strong>. Click below to join the workspace.
            </p>
            {statusMsg && <div className="text-rose-500">{statusMsg}</div>}
            <Button onClick={accept} disabled={loading} className="w-full">
              {loading ? "Joining..." : "Accept Invitation"}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
};
