import { API_BASE } from "@/lib/api";
import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Eye, EyeOff, Save, Shield, User, Lock, CheckCircle2, AlertCircle } from "lucide-react";

export default function AccountPage() {
  const navigate = useNavigate();
  const [userEmail, setUserEmail] = useState("");
  
  // Profile state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState("User");
  const [createdAt, setCreatedAt] = useState("");
  
  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  
  // Show/Hide password toggles
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  
  // UX State
  const [loading, setLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState({ type: "", text: "" });
  const [passwordMessage, setPasswordMessage] = useState({ type: "", text: "" });

  useEffect(() => {
    const email = localStorage.getItem("user_email");
    if (!email) {
      navigate("/login");
      return;
    }
    setUserEmail(email);
    fetchProfile(email);
  }, []);

  const fetchProfile = async (email: string) => {
    try {
      const response = await fetch(`${API_BASE}/users/profile`, {
        method: "GET",
        headers: {
          "x-user-email": email,
        },
      });

      if (!response.ok) {
        throw new Error("Failed to load user profile");
      }

      const res = await response.json();
      if (res.status === "success" && res.data) {
        setFirstName(res.data.first_name || "");
        setLastName(res.data.last_name || "");
        setRole(res.data.role || "User");
        if (res.data.created_at) {
          setCreatedAt(new Date(res.data.created_at).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
          }));
        }
      }
    } catch (err: any) {
      setProfileMessage({ type: "error", text: err.message || "Error loading profile" });
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage({ type: "", text: "" });
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/users/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": userEmail,
        },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error?.message || "Failed to update profile");
      }

      const res = await response.json();
      setProfileMessage({ type: "success", text: "Profile updated successfully" });
      
      if (res.data) {
        setFirstName(res.data.first_name || "");
        setLastName(res.data.last_name || "");
      }
    } catch (err: any) {
      setProfileMessage({ type: "error", text: err.message || "Failed to update profile" });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage({ type: "", text: "" });

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordMessage({ type: "error", text: "All fields are required" });
      return;
    }

    if (newPassword.length < 4) {
      setPasswordMessage({ type: "error", text: "New password must be at least 4 characters long" });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: "error", text: "New passwords do not match" });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/users/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": userEmail,
        },
        body: JSON.stringify({
          password: currentPassword,
          new_password: newPassword,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error?.message || "Failed to update password");
      }

      setPasswordMessage({ type: "success", text: "Password changed successfully" });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPasswordMessage({ type: "error", text: err.message || "Failed to update password" });
    } finally {
      setLoading(false);
    }
  };

  const getInitials = () => {
    if (firstName || lastName) {
      return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
    }
    if (userEmail) {
      return userEmail.charAt(0).toUpperCase();
    }
    return "U";
  };

  const displayName = (firstName || lastName) ? `${firstName} ${lastName}`.trim() : userEmail.split("@")[0] || "User";

  return (
    <div className="min-h-screen bg-[#fbf9f8] text-[#333333] font-sans flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white border-b border-[#E5E7EB] px-8 py-4 flex items-center justify-between shadow-sm sticky top-0 z-10">
        <div className="flex items-center space-x-8">
          <Link to="/dashboard" className="flex items-center space-x-3 text-xl font-semibold tracking-tight text-[#0F2747]">
            <img 
              src="/growth_partner_login.ico" 
              alt="Data Masking Logo" 
              className="h-8 w-auto object-contain" 
            />
            <span>Data Masking</span>
          </Link>
        </div>
        
        <div className="flex items-center space-x-4">
          <div className="text-sm text-[#5d5f5f]">
            Logged in as: <span className="font-semibold text-[#0F2747]">{userEmail}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")} className="border-gray-200 text-[#0F2747] hover:bg-gray-50 cursor-pointer">
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Dashboard
          </Button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 container mx-auto px-4 sm:px-6 lg:px-8 py-10 max-w-6xl space-y-8 animate-in fade-in duration-300">
        {/* Page Title Header */}
        <div className="flex items-center space-x-4 border-b border-[#E5E7EB] pb-6">
          <Button 
            variant="outline" 
            size="icon" 
            onClick={() => navigate("/dashboard")} 
            className="h-10 w-10 border-gray-200 text-[#5d5f5f] hover:text-[#0F2747] hover:bg-white cursor-pointer shadow-sm"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2747]">Account Settings</h1>
            <p className="text-sm text-[#5d5f5f] mt-1">
              Manage your personal information and account security.
            </p>
          </div>
        </div>

        {/* Aligned 3-Column Responsive Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* Left Column: Quick Profile Summary Card */}
          <div className="lg:col-span-1">
            <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-xl overflow-hidden sticky top-24">
              <CardHeader className="flex flex-col items-center text-center pt-8 pb-6 px-6 bg-gradient-to-b from-[#0F2747]/5 to-transparent">
                <div className="h-20 w-20 rounded-full bg-[#0F2747] text-white flex items-center justify-center text-xl font-bold mb-4 shadow-md ring-4 ring-white">
                  {getInitials()}
                </div>
                <h3 className="font-bold text-lg text-[#0F2747]">{displayName}</h3>
                <p className="text-xs text-[#5d5f5f] mt-1 break-all">{userEmail}</p>
                
                <div className="mt-4 flex flex-wrap gap-2 justify-center">
                  <span className="text-xs font-semibold px-3 py-1 rounded-full border border-blue-200 bg-blue-50 text-blue-800 flex items-center shadow-2xs">
                    <Shield className="h-3.5 w-3.5 mr-1.5 text-blue-600" /> {role}
                  </span>
                </div>
              </CardHeader>

              <CardContent className="border-t border-[#E5E7EB] p-6 space-y-4 text-xs text-[#5d5f5f]">
                <div className="flex justify-between items-center py-1 border-b border-gray-100 pb-3">
                  <span className="text-[#5d5f5f]">Account Role</span>
                  <span className="font-semibold text-[#0F2747] bg-gray-100 px-2.5 py-0.5 rounded">{role}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-gray-100 pb-3">
                  <span className="text-[#5d5f5f]">Account Status</span>
                  <span className="inline-flex items-center text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span> Active
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-[#5d5f5f]">Member Since</span>
                  <span className="font-semibold text-[#0F2747]">{createdAt || "N/A"}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Details & Password Edit Forms (Aligned Span 2) */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* Card 1: Personal Details */}
            <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-xl overflow-hidden">
              <CardHeader className="border-b border-[#E5E7EB] pb-4 pt-6 px-6 bg-white">
                <CardTitle className="text-lg font-bold text-[#0F2747] flex items-center">
                  <User className="h-5 w-5 mr-2 text-[#0F2747]" /> Personal Details
                </CardTitle>
                <CardDescription className="text-xs text-[#5d5f5f] mt-1">
                  Update your contact details here.
                </CardDescription>
              </CardHeader>
              
              <CardContent className="p-6">
                <form onSubmit={handleUpdateProfile} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#333333]">First Name</label>
                      <Input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name"
                        className="bg-white border-[#E5E7EB] focus:ring-2 focus:ring-[#0F2747]/20 focus:border-[#0F2747] rounded-lg h-10 text-sm"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#333333]">Last Name</label>
                      <Input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name"
                        className="bg-white border-[#E5E7EB] focus:ring-2 focus:ring-[#0F2747]/20 focus:border-[#0F2747] rounded-lg h-10 text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-semibold text-[#333333]">Email Address</label>
                      <span className="text-[10px] text-gray-400 font-medium flex items-center">
                        <Lock className="h-3 w-3 mr-1" /> Read Only
                      </span>
                    </div>
                    <Input
                      type="email"
                      value={userEmail}
                      disabled
                      className="bg-[#f6f3f2] border-[#E5E7EB] text-[#666666] rounded-lg h-10 text-sm cursor-not-allowed font-mono"
                    />
                  </div>

                  {profileMessage.text && (
                    <div className={`text-xs font-medium p-3 rounded-lg border flex items-center ${
                      profileMessage.type === "success" 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
                        : "bg-red-50 border-red-200 text-red-800"
                    }`}>
                      {profileMessage.type === "success" ? (
                        <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 mr-2 text-red-600 shrink-0" />
                      )}
                      {profileMessage.text}
                    </div>
                  )}

                  <div className="flex justify-end pt-2 border-t border-gray-100">
                    <Button 
                      type="submit" 
                      disabled={loading} 
                      className="bg-[#0F2747] hover:bg-[#001130] text-white px-6 rounded-lg h-10 text-sm font-medium transition-all shadow-sm cursor-pointer"
                    >
                      <Save className="h-4 w-4 mr-2" /> Save Details
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Card 2: Change Password */}
            <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-xl overflow-hidden">
              <CardHeader className="border-b border-[#E5E7EB] pb-4 pt-6 px-6 bg-white">
                <CardTitle className="text-lg font-bold text-[#0F2747] flex items-center">
                  <Lock className="h-5 w-5 mr-2 text-[#0F2747]" /> Change Password
                </CardTitle>
                <CardDescription className="text-xs text-[#5d5f5f] mt-1">
                  Change the password used to access your account.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6">
                <form onSubmit={handleUpdatePassword} className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#333333]">Current Password</label>
                    <div className="relative flex items-center">
                      <Input
                        type={showCurrent ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="bg-white border-[#E5E7EB] focus:ring-2 focus:ring-[#0F2747]/20 focus:border-[#0F2747] rounded-lg h-10 text-sm pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrent(!showCurrent)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5d5f5f] hover:text-[#0F2747] focus:outline-none cursor-pointer p-1"
                      >
                        {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#333333]">New Password</label>
                      <div className="relative flex items-center">
                        <Input
                          type={showNew ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••••"
                          className="bg-white border-[#E5E7EB] focus:ring-2 focus:ring-[#0F2747]/20 focus:border-[#0F2747] rounded-lg h-10 text-sm pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowNew(!showNew)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5d5f5f] hover:text-[#0F2747] focus:outline-none cursor-pointer p-1"
                        >
                          {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#333333]">Confirm New Password</label>
                      <div className="relative flex items-center">
                        <Input
                          type={showConfirm ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="bg-white border-[#E5E7EB] focus:ring-2 focus:ring-[#0F2747]/20 focus:border-[#0F2747] rounded-lg h-10 text-sm pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirm(!showConfirm)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5d5f5f] hover:text-[#0F2747] focus:outline-none cursor-pointer p-1"
                        >
                          {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {passwordMessage.text && (
                    <div className={`text-xs font-medium p-3 rounded-lg border flex items-center ${
                      passwordMessage.type === "success" 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
                        : "bg-red-50 border-red-200 text-red-800"
                    }`}>
                      {passwordMessage.type === "success" ? (
                        <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 mr-2 text-red-600 shrink-0" />
                      )}
                      {passwordMessage.text}
                    </div>
                  )}

                  <div className="flex justify-end pt-2 border-t border-gray-100">
                    <Button 
                      type="submit" 
                      disabled={loading} 
                      className="bg-[#0F2747] hover:bg-[#001130] text-white px-6 rounded-lg h-10 text-sm font-medium transition-all shadow-sm cursor-pointer"
                    >
                      <Save className="h-4 w-4 mr-2" /> Update Password
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

          </div>
        </div>
      </main>
    </div>
  );
}
