import { API_BASE } from "@/lib/api";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email) {
      setError("Email is required");
      return;
    }

    const emailTrimmed = email.trim().toLowerCase();

    if (!password || password.length < 4) {
      setError("Password must be at least 4 characters long");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email: emailTrimmed, password })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error?.message || data.detail || "Invalid email or password");
      }

      localStorage.setItem("user_email", emailTrimmed);
      navigate("/dashboard");
    } catch (err: any) {
      setError(err.message || "Failed to connect to backend");
      console.error("Failed to login:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf9f8] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans text-[#333333]">
      <div className="max-w-md w-full space-y-8">
        <div className="flex flex-col items-center">
          <img 
            src="/growth_partner_login.ico" 
            alt="Data Masking Logo" 
            className="h-24 w-auto object-contain mb-6" 
          />
          <h2 className="text-center text-3xl font-extrabold text-[#0F2747]">
            Sign in to Data Masking
          </h2>
          <p className="mt-2 text-center text-sm text-[#5d5f5f]">
            Access the Data Sanitization Suite
          </p>
        </div>
        
        <Card className="shadow-lg border-[#E5E7EB] bg-white rounded-xl">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-semibold text-[#0F2747]">Login details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleLogin} className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-[#333333]">Email Address</label>
                  <Input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@admin.com" 
                    className="bg-white border-[#E5E7EB] focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] rounded transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-semibold text-[#333333]">Password</label>
                    <Link to="/forgot-password" className="text-sm font-medium text-[#3B82F6] hover:text-[#0F2747] transition-colors">
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative flex items-center">
                    <Input 
                      type={showPassword ? "text" : "password"} 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••" 
                      className="bg-white border-[#E5E7EB] focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] rounded transition-all pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5d5f5f] hover:text-[#0F2747] focus:outline-none cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <div className="text-sm text-red-500 font-medium">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={loading} className="w-full bg-[#0F2747] hover:bg-[#001130] text-white rounded py-6 text-base font-medium shadow-sm transition-all cursor-pointer">
                {loading ? "Signing In..." : "Sign In"}
              </Button>
            </form>
            
            <p className="text-center text-sm text-[#5d5f5f]">
              Don't have an account?{" "}
              <Link to="/signup" className="font-semibold text-[#3B82F6] hover:text-[#0F2747] transition-colors">
                Create one now
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
