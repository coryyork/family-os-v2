import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Redirect, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  token: z.string().min(1, "Reset token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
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
  const [location] = useLocation();
  const [activeTab, setActiveTab] = useState("login");
  const [resetStep, setResetStep] = useState<"request" | "reset">("request");
  const [resetToken, setResetToken] = useState("");
  const { toast } = useToast();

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
      token: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onLoginSubmit = (data: LoginFormData) => {
    loginMutation.mutate(data);
  };

  const onRegisterSubmit = (data: RegisterFormData) => {
    const { confirmPassword, ...registerData } = data;
    registerMutation.mutate(registerData);
  };

  const forgotPasswordMutation = useMutation({
    mutationFn: async (data: ForgotPasswordFormData) => {
      const res = await apiRequest("POST", "/api/auth/forgot-password", data);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Reset email sent",
        description: "Check your email for password reset instructions.",
      });
      setResetStep("reset");
    },
    onError: (error: Error) => {
      toast({
        title: "Request failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (data: ResetPasswordFormData) => {
      const { confirmPassword, ...resetData } = data;
      const res = await apiRequest("POST", "/api/auth/reset-password", resetData);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Password reset successful",
        description: "Your password has been reset. You can now sign in.",
      });
      setActiveTab("login");
      setResetStep("request");
      resetPasswordForm.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Reset failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onForgotPasswordSubmit = (data: ForgotPasswordFormData) => {
    forgotPasswordMutation.mutate(data);
  };

  const onResetPasswordSubmit = (data: ResetPasswordFormData) => {
    resetPasswordMutation.mutate(data);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resetTokenFromUrl = params.get('reset');
    
    if (resetTokenFromUrl) {
      setActiveTab("forgot-password");
      setResetStep("reset");
      resetPasswordForm.setValue('token', resetTokenFromUrl);
      
      toast({
        title: "Reset link detected",
        description: "Enter your new password to complete the reset.",
      });
    }
  }, [location]);

  // Redirect if already authenticated (after all hooks are defined)
  if (user) {
    return <Redirect to="/dashboard" />;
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

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3 h-11 touch-manipulation">
              <TabsTrigger value="login" data-testid="tab-login" className="text-sm font-medium touch-manipulation">Sign In</TabsTrigger>
              <TabsTrigger value="register" data-testid="tab-register" className="text-sm font-medium touch-manipulation">Sign Up</TabsTrigger>
              <TabsTrigger value="forgot-password" data-testid="tab-forgot-password" className="text-sm font-medium touch-manipulation">Reset</TabsTrigger>
            </TabsList>

            <TabsContent value="login">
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
                  
                  {/* Forgot Password Link */}
                  <div className="text-center mt-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab("forgot-password")}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors underline-offset-4 hover:underline"
                      data-testid="link-forgot-password"
                    >
                      Forgot your password?
                    </button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="register">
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
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="forgot-password">
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-xl sm:text-2xl">
                    {resetStep === "request" ? "Reset Password" : "Enter New Password"}
                  </CardTitle>
                  <CardDescription className="text-sm">
                    {resetStep === "request" 
                      ? "Enter your email address and we'll send you a reset link"
                      : "Enter the reset token from your email and your new password"
                    }
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {resetStep === "request" ? (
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
                                  data-testid="input-email-forgot"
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
                          disabled={forgotPasswordMutation.isPending}
                          data-testid="button-send-reset"
                        >
                          {forgotPasswordMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : null}
                          Send Reset Email
                        </Button>
                      </form>
                    </Form>
                  ) : (
                    <Form {...resetPasswordForm}>
                      <form onSubmit={resetPasswordForm.handleSubmit(onResetPasswordSubmit)} className="space-y-5">
                        <FormField
                          control={resetPasswordForm.control}
                          name="token"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Reset Token</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="Enter reset token from email" 
                                  data-testid="input-token-reset"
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
                          name="password"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>New Password</FormLabel>
                              <FormControl>
                                <Input 
                                  type="password" 
                                  placeholder="Enter new password" 
                                  data-testid="input-new-password"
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
                                  placeholder="Confirm new password" 
                                  data-testid="input-confirm-new-password"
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
                  )}
                  
                  {/* Back to login link */}
                  <div className="text-center mt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("login");
                        setResetStep("request");
                        forgotPasswordForm.reset();
                        resetPasswordForm.reset();
                      }}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors underline-offset-4 hover:underline"
                      data-testid="link-back-to-login"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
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
