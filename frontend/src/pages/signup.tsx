import { API_BASE } from "@/lib/api";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff } from "lucide-react";

export default function SignupPage() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!firstName || !lastName || !email || !password) {
      setError("All fields are required");
      return;
    }

    if (password.length < 4) {
      setError("Password must be at least 4 characters long");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/signup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          full_name: firstName,
          company_name: lastName,
          email: email.trim().toLowerCase(),
          password: password
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Signup failed");
      }

      const data = await response.json();
      localStorage.setItem("user_email", data.email);
      navigate("/dashboard");
    } catch (err: any) {
      setError(err.message || "Failed to connect to backend");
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
            Create an account
          </h2>
          <p className="mt-2 text-center text-sm text-[#5d5f5f]">
            Start securing your datasets today
          </p>
        </div>
        
        <Card className="shadow-lg border-[#E5E7EB] bg-white rounded-xl">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-semibold text-[#0F2747]">Your details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleSignup} className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-[#333333]">First Name</label>
                  <Input 
                    type="text" 
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="John" 
                    className="bg-white border-[#E5E7EB] focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] rounded transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-[#333333]">Last Name</label>
                  <Input 
                    type="text" 
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Doe" 
                    className="bg-white border-[#E5E7EB] focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] rounded transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-[#333333]">Email Address</label>
                  <Input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com" 
                    className="bg-white border-[#E5E7EB] focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] rounded transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-[#333333]">Password</label>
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
                {loading ? "Signing Up..." : "Sign Up"}
              </Button>
            </form>
            
            <p className="text-center text-sm text-[#5d5f5f]">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-[#3B82F6] hover:text-[#0F2747] transition-colors">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
