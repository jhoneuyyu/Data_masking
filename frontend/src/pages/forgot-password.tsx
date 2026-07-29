import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";

export default function ForgotPasswordPage() {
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
            Reset your password
          </h2>
          <p className="mt-2 text-center text-sm text-[#5d5f5f]">
            Enter your email to receive a recovery link
          </p>
        </div>
        
        <Card className="shadow-lg border-[#E5E7EB] bg-white rounded-xl">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-semibold text-[#0F2747]">Account Recovery</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-[#333333]">Email Address</label>
                <Input 
                  type="email" 
                  placeholder="name@company.com" 
                  className="bg-white border-[#E5E7EB] focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] rounded transition-all"
                />
              </div>
            </div>

            <Button className="w-full bg-[#0F2747] hover:bg-[#001130] text-white rounded py-6 text-base font-medium shadow-sm transition-all cursor-pointer">
              Send Reset Link
            </Button>
            
            <p className="text-center text-sm text-[#5d5f5f]">
              Remembered your password?{" "}
              <Link to="/login" className="font-semibold text-[#3B82F6] hover:text-[#0F2747] transition-colors">
                Back to sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
