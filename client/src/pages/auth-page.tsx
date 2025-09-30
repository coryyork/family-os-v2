import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Redirect, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertUserSchema } from "@shared/schema";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const loginSchema = z.object({
  username: z.string().email("Please enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = insertUserSchema.extend({
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

const forgotPasswordSchema = z.object({
  email: z.string().email("Please enter a valid email"),
});

const resetPasswordSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type LoginFormData = z.infer<typeof loginSchema>;
type RegisterFormData = z.infer<typeof registerSchema>;
type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;
type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

export default function AuthPage() {
  const { user, loginMutation, registerMutation } = useAuth();
  const [showRegister, setShowRegister] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const { toast } = useToast();
  const searchString = useSearch();

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      password: "",
      confirmPassword: "",
      name: "",
      companyId: "",
      role: "team_member",
    },
  });

  const forgotPasswordForm = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const resetPasswordForm = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    const params = new URLSearchParams(searchString);
    const token = params.get('reset');
    if (token) {
      setResetToken(token);
    }
  }, [searchString]);

  const forgotPasswordMutation = useMutation({
    mutationFn: async (data: ForgotPasswordFormData) => {
      const res = await apiRequest("POST", "/api/auth/forgot-password", data);
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Reset link sent",
        description: "Check your email for a password reset link",
      });
      forgotPasswordForm.reset();
      setShowForgotPassword(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send reset link",
        variant: "destructive",
      });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (data: ResetPasswordFormData) => {
      const res = await apiRequest("POST", "/api/auth/reset-password", {
        token: resetToken,
        password: data.password,
      });
      return res.json();
    },
    onSuccess: (response: any) => {
      if (response.user) {
        // User was auto-logged in, redirect to home
        toast({ title: "Password reset successful", description: "You have been logged in automatically." });
        window.location.href = "/";
      } else {
        // Auto-login failed, show success message
        toast({ title: "Password reset successful", description: "Please log in with your new password." });
        setResetToken(null); // Clear reset token to show login form
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Invalid or expired reset token",
        variant: "destructive",
      });
    },
  });

  const onLoginSubmit = (data: LoginFormData) => {
    loginMutation.mutate(data);
  };

  const onRegisterSubmit = (data: RegisterFormData) => {
    const { confirmPassword, ...registerData } = data;
    registerMutation.mutate(registerData);
  };

  const onForgotPasswordSubmit = (data: ForgotPasswordFormData) => {
    forgotPasswordMutation.mutate(data);
  };

  const onResetPasswordSubmit = (data: ResetPasswordFormData) => {
    resetPasswordMutation.mutate(data);
  };

  // Redirect if already authenticated (after all hooks are defined)
  if (user) {
    return <Redirect to="/" />;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left side - Forms */}
      <div className="flex-1 flex items-start sm:items-center justify-center p-4 sm:p-6 lg:p-8 bg-background overflow-y-auto">
        <div className="w-full max-w-md my-8 sm:my-0">
          <div className="flex items-center justify-center sm:justify-start space-x-3 mb-6 sm:mb-8">
            <div className="w-10 h-10 sm:w-8 sm:h-8 bg-black rounded flex items-center justify-center">
              <span className="text-white font-bold text-base sm:text-sm">0</span>
            </div>
            <div>
              <div className="font-bold text-foreground text-xl sm:text-lg">DayZero</div>
              <div className="text-sm sm:text-xs text-muted-foreground">.TEAM</div>
            </div>
          </div>

          {resetToken ? (
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-xl sm:text-2xl">Set New Password</CardTitle>
                <CardDescription className="text-sm">
                  Enter your new password below
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...resetPasswordForm}>
                  <form onSubmit={resetPasswordForm.handleSubmit(onResetPasswordSubmit)} className="space-y-5">
                    <FormField
                      control={resetPasswordForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>New Password</FormLabel>
                          <FormControl>
                            <Input 
                              type="password" 
                              placeholder="Enter your new password" 
                              data-testid="input-password-reset"
                              className="h-11 text-base"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={resetPasswordForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirm New Password</FormLabel>
                          <FormControl>
                            <Input 
                              type="password" 
                              placeholder="Confirm your new password" 
                              data-testid="input-confirm-password-reset"
                              className="h-11 text-base"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button 
                      type="submit" 
                      className="w-full h-11 text-base font-medium touch-manipulation" 
                      disabled={resetPasswordMutation.isPending}
                      data-testid="button-reset-password"
                    >
                      {resetPasswordMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : null}
                      Reset Password
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          ) : showForgotPassword ? (
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-xl sm:text-2xl">Reset Password</CardTitle>
                <CardDescription className="text-sm">
                  Enter your email address and we'll send you a reset link
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Test input - temporary debugging */}
                <div className="mb-4 p-2 border border-yellow-500 bg-yellow-50 dark:bg-yellow-900/10">
                  <p className="text-xs text-yellow-700 dark:text-yellow-400 mb-1">Test Input (for debugging):</p>
                  <input 
                    type="text" 
                    placeholder="Can you type here?" 
                    className="w-full p-2 border rounded"
                    onChange={(e) => console.log('Test input:', e.target.value)}
                  />
                </div>
                
                <Form {...forgotPasswordForm}>
                  <form onSubmit={forgotPasswordForm.handleSubmit(onForgotPasswordSubmit)} className="space-y-5">
                    <FormField
                      control={forgotPasswordForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input 
                              type="email" 
                              placeholder="Enter your email" 
                              data-testid="input-email-forgot-password"
                              className="h-11 text-base"
                              disabled={false}
                              readOnly={false}
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button 
                      type="submit" 
                      className="w-full h-11 text-base font-medium touch-manipulation" 
                      disabled={forgotPasswordMutation.isPending}
                      data-testid="button-send-reset-link"
                    >
                      {forgotPasswordMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : null}
                      Send Reset Link
                    </Button>
                  </form>
                </Form>
                
                {/* Back to Sign In Link */}
                <div className="text-center mt-4">
                  <p className="text-sm text-muted-foreground">
                    Remember your password?{" "}
                    <button
                      type="button"
                      onClick={() => setShowForgotPassword(false)}
                      className="text-foreground hover:underline font-medium"
                      data-testid="link-back-to-signin"
                    >
                      Back to sign in
                    </button>
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : !showRegister ? (
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-xl sm:text-2xl">Welcome back</CardTitle>
                  <CardDescription className="text-sm">
                    Sign in to your DayZero.TEAM account
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Form {...loginForm}>
                    <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-5">
                      <FormField
                        control={loginForm.control}
                        name="username"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl>
                              <Input 
                                type="email" 
                                placeholder="Enter your email" 
                                data-testid="input-email-login"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={loginForm.control}
                        name="password"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Password</FormLabel>
                            <FormControl>
                              <Input 
                                type="password" 
                                placeholder="Enter your password" 
                                data-testid="input-password-login"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {/* Forgot Password Link - moved outside FormItem */}
                      <div className="text-right -mt-3">
                        <button 
                          type="button"
                          onClick={() => {
                            forgotPasswordForm.reset();
                            setShowForgotPassword(true);
                          }}
                          className="text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 underline font-medium"
                          data-testid="link-forgot-password"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <Button 
                        type="submit" 
                        className="w-full h-11 text-base font-medium touch-manipulation" 
                        disabled={loginMutation.isPending}
                        data-testid="button-login"
                      >
                        {loginMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : null}
                        Sign In
                      </Button>
                    </form>
                  </Form>
                  
                  {/* Sign Up Link */}
                  <div className="text-center mt-4">
                    <p className="text-sm text-muted-foreground">
                      Don't have an account?{" "}
                      <button
                        type="button"
                        onClick={() => setShowRegister(true)}
                        className="text-foreground hover:underline font-medium"
                        data-testid="link-signup"
                      >
                        Please sign up
                      </button>
                    </p>
                  </div>
                </CardContent>
              </Card>
          ) : (
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-xl sm:text-2xl">Create account</CardTitle>
                  <CardDescription className="text-sm">
                    Join DayZero.TEAM and start managing your team
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Form {...registerForm}>
                    <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-5">
                      <FormField
                        control={registerForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Full Name</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Enter your full name" 
                                data-testid="input-name-register"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={registerForm.control}
                        name="username"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl>
                              <Input 
                                type="email" 
                                placeholder="Enter your email" 
                                data-testid="input-email-register"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={registerForm.control}
                        name="companyId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Company Name</FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Enter your company name" 
                                data-testid="input-company-register"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={registerForm.control}
                        name="password"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Password</FormLabel>
                            <FormControl>
                              <Input 
                                type="password" 
                                placeholder="Enter your password" 
                                data-testid="input-password-register"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={registerForm.control}
                        name="confirmPassword"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Confirm Password</FormLabel>
                            <FormControl>
                              <Input 
                                type="password" 
                                placeholder="Confirm your password" 
                                data-testid="input-confirm-password-register"
                                className="h-11 text-base"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <Button 
                        type="submit" 
                        className="w-full h-11 text-base font-medium touch-manipulation" 
                        disabled={registerMutation.isPending}
                        data-testid="button-register"
                      >
                        {registerMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : null}
                        Create Account
                      </Button>
                    </form>
                  </Form>
                  
                  {/* Back to Sign In Link */}
                  <div className="text-center mt-4">
                    <p className="text-sm text-muted-foreground">
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => setShowRegister(false)}
                        className="text-foreground hover:underline font-medium"
                        data-testid="link-signin"
                      >
                        Sign in
                      </button>
                    </p>
                  </div>
                </CardContent>
              </Card>
          )}

        </div>
      </div>

      {/* Right side - Hero Section */}
      <div className="hidden lg:flex flex-1 bg-gradient-to-br from-primary to-primary/80 p-8 items-center justify-center text-primary-foreground">
        <div className="max-w-lg text-center">
          <div className="w-16 h-16 bg-black rounded-lg flex items-center justify-center mx-auto mb-6">
            <span className="text-white font-bold text-2xl">0</span>
          </div>
          <h1 className="text-3xl font-bold mb-4">Welcome to DayZero.TEAM</h1>
          <p className="text-lg mb-6 opacity-90">
            The ultimate team productivity platform for managing goals, projects, todos, and issues.
          </p>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="bg-white/10 rounded-lg p-4">
              <div className="font-semibold mb-1">Team Management</div>
              <div className="opacity-80">Organize and lead your teams effectively</div>
            </div>
            <div className="bg-white/10 rounded-lg p-4">
              <div className="font-semibold mb-1">Goal Tracking</div>
              <div className="opacity-80">Set and achieve ambitious targets</div>
            </div>
            <div className="bg-white/10 rounded-lg p-4">
              <div className="font-semibold mb-1">Project Control</div>
              <div className="opacity-80">Manage complex projects with ease</div>
            </div>
            <div className="bg-white/10 rounded-lg p-4">
              <div className="font-semibold mb-1">Issue Resolution</div>
              <div className="opacity-80">Track and resolve problems quickly</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
