import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { ClipboardList, Loader2, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Send } from "lucide-react";
import { Helmet } from "react-helmet-async";

interface QuizQuestion {
  id: string;
  questionText: string;
  questionType: "multiple_choice" | "true_false" | "text";
  options: string[] | null;
  orderIndex: number;
}

interface PublicQuizData {
  title: string;
  description: string | null;
  questions: QuizQuestion[];
}

export default function PublicQuizPage() {
  const { token } = useParams<{ token: string }>();
  const { toast } = useToast();
  const [respondentName, setRespondentName] = useState("");
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [score, setScore] = useState<{ score: number; total: number } | null>(null);

  useEffect(() => {
    const savedName = localStorage.getItem(`quiz_${token}_name`);
    if (savedName) {
      setRespondentName(savedName);
    }
  }, [token]);

  const { data: quizData, isLoading, error } = useQuery<PublicQuizData>({
    queryKey: ["/api/public/quiz", token],
    queryFn: async () => {
      const res = await fetch(`/api/public/quiz/${token}`);
      if (!res.ok) {
        throw new Error("Quiz not found or no longer available");
      }
      return res.json();
    },
    enabled: !!token,
  });

  const submitQuizMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/quiz/${token}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ respondentName, answers }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to submit quiz");
      }
      return res.json();
    },
    onSuccess: (data) => {
      setHasSubmitted(true);
      setScore({ score: data.score, total: data.totalQuestions });
      localStorage.setItem(`quiz_${token}_name`, respondentName);
      toast({
        title: "Quiz submitted!",
        description: "Your responses have been recorded",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to submit quiz",
        variant: "destructive",
      });
    },
  });

  const handleAnswerChange = (questionId: string, value: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }));
  };

  const handleSubmit = () => {
    if (!respondentName.trim()) {
      toast({
        title: "Name required",
        description: "Please enter your name before submitting",
        variant: "destructive",
      });
      return;
    }
    submitQuizMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <Loader2 className="h-8 w-8 animate-spin text-white" />
      </div>
    );
  }

  if (error || !quizData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Quiz Not Found</h2>
            <p className="text-muted-foreground">
              This quiz may have been removed or made private.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (hasSubmitted && score) {
    const percentage = Math.round((score.score / score.total) * 100);
    return (
      <>
        <Helmet>
          <title>Quiz Complete | Family OS</title>
        </Helmet>
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
          <Card className="max-w-md w-full border-purple-500/30 bg-slate-800/50 backdrop-blur">
            <CardContent className="pt-6 text-center">
              <CheckCircle2 className="h-16 w-16 text-green-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-white mb-2">Quiz Complete!</h2>
              <p className="text-slate-300 mb-4">Thank you for completing the quiz, {respondentName}!</p>
              <div className="bg-slate-700/50 rounded-lg p-6 mb-4">
                <p className="text-4xl font-bold text-purple-400 mb-2">{score.score} / {score.total}</p>
                <Progress value={percentage} className="h-3 mb-2" />
                <p className="text-slate-400">{percentage}% correct</p>
              </div>
              <p className="text-sm text-slate-400">
                Your responses have been recorded.
              </p>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  const sortedQuestions = [...quizData.questions].sort((a, b) => a.orderIndex - b.orderIndex);
  const currentQuestion = sortedQuestions[currentQuestionIndex];
  const progress = ((currentQuestionIndex + 1) / sortedQuestions.length) * 100;
  const allQuestionsAnswered = sortedQuestions.every(q => answers[q.id]?.trim());

  return (
    <>
      <Helmet>
        <title>{quizData.title} - Quiz | Family OS</title>
        <meta name="description" content={`Take the quiz: ${quizData.title}`} />
      </Helmet>
      
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 md:p-8">
        <div className="max-w-2xl mx-auto space-y-6">
          <Card className="border-purple-500/30 bg-slate-800/50 backdrop-blur">
            <CardHeader className="text-center">
              <div className="mx-auto p-3 rounded-full bg-purple-500/20 w-fit mb-4">
                <ClipboardList className="h-8 w-8 text-purple-400" />
              </div>
              <CardTitle className="text-2xl text-white">{quizData.title}</CardTitle>
              {quizData.description && (
                <CardDescription className="text-slate-300">
                  {quizData.description}
                </CardDescription>
              )}
              <p className="text-sm text-slate-400 mt-2">
                {sortedQuestions.length} questions
              </p>
            </CardHeader>
          </Card>

          <Card className="bg-slate-800/50 backdrop-blur border-slate-700">
            <CardContent className="pt-6">
              <Label htmlFor="respondent-name" className="text-white">Your Name</Label>
              <Input
                id="respondent-name"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="Enter your name"
                className="mt-2 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400"
                data-testid="input-respondent-name"
              />
            </CardContent>
          </Card>

          {sortedQuestions.length > 0 && currentQuestion && (
            <Card className="bg-slate-800/50 backdrop-blur border-slate-700">
              <CardHeader>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-slate-400">
                    Question {currentQuestionIndex + 1} of {sortedQuestions.length}
                  </span>
                  <span className="text-sm text-purple-400">
                    {Math.round(progress)}% complete
                  </span>
                </div>
                <Progress value={progress} className="h-2" />
              </CardHeader>
              <CardContent className="space-y-4">
                <h3 className="text-lg font-medium text-white">
                  {currentQuestion.questionText}
                </h3>

                {currentQuestion.questionType === "multiple_choice" && currentQuestion.options && (
                  <RadioGroup
                    value={answers[currentQuestion.id] || ""}
                    onValueChange={(value) => handleAnswerChange(currentQuestion.id, value)}
                    className="space-y-3"
                  >
                    {currentQuestion.options.map((option, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center space-x-3 p-3 rounded-lg border transition-all cursor-pointer ${
                          answers[currentQuestion.id] === option
                            ? 'border-purple-500 bg-purple-900/30'
                            : 'border-slate-600 hover:border-purple-500/50 bg-slate-700/30'
                        }`}
                        onClick={() => handleAnswerChange(currentQuestion.id, option)}
                      >
                        <RadioGroupItem value={option} id={`option-${idx}`} />
                        <Label htmlFor={`option-${idx}`} className="text-white flex-1 cursor-pointer">
                          {option}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                )}

                {currentQuestion.questionType === "true_false" && (
                  <RadioGroup
                    value={answers[currentQuestion.id] || ""}
                    onValueChange={(value) => handleAnswerChange(currentQuestion.id, value)}
                    className="space-y-3"
                  >
                    {["True", "False"].map((option) => (
                      <div
                        key={option}
                        className={`flex items-center space-x-3 p-3 rounded-lg border transition-all cursor-pointer ${
                          answers[currentQuestion.id] === option
                            ? 'border-purple-500 bg-purple-900/30'
                            : 'border-slate-600 hover:border-purple-500/50 bg-slate-700/30'
                        }`}
                        onClick={() => handleAnswerChange(currentQuestion.id, option)}
                      >
                        <RadioGroupItem value={option} id={`tf-${option}`} />
                        <Label htmlFor={`tf-${option}`} className="text-white flex-1 cursor-pointer">
                          {option}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                )}

                {currentQuestion.questionType === "text" && (
                  <Textarea
                    value={answers[currentQuestion.id] || ""}
                    onChange={(e) => handleAnswerChange(currentQuestion.id, e.target.value)}
                    placeholder="Type your answer here..."
                    className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400 min-h-[100px]"
                    data-testid="textarea-text-answer"
                  />
                )}

                <div className="flex items-center justify-between pt-4">
                  <Button
                    variant="outline"
                    onClick={() => setCurrentQuestionIndex(Math.max(0, currentQuestionIndex - 1))}
                    disabled={currentQuestionIndex === 0}
                    className="border-slate-600 text-slate-300 hover:bg-slate-700"
                    data-testid="button-prev-question"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Previous
                  </Button>

                  {currentQuestionIndex === sortedQuestions.length - 1 ? (
                    <Button
                      onClick={handleSubmit}
                      disabled={!allQuestionsAnswered || !respondentName.trim() || submitQuizMutation.isPending}
                      className="bg-purple-600 hover:bg-purple-700"
                      data-testid="button-submit-quiz"
                    >
                      {submitQuizMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Send className="h-4 w-4 mr-1" />
                          Submit Quiz
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      onClick={() => setCurrentQuestionIndex(Math.min(sortedQuestions.length - 1, currentQuestionIndex + 1))}
                      className="bg-purple-600 hover:bg-purple-700"
                      data-testid="button-next-question"
                    >
                      Next
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="bg-slate-800/50 backdrop-blur border-slate-700">
            <CardContent className="pt-4">
              <div className="flex flex-wrap gap-2 justify-center">
                {sortedQuestions.map((q, idx) => (
                  <Button
                    key={q.id}
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentQuestionIndex(idx)}
                    className={`w-10 h-10 p-0 ${
                      idx === currentQuestionIndex
                        ? 'border-purple-500 bg-purple-900/50 text-purple-300'
                        : answers[q.id]
                          ? 'border-green-500 bg-green-900/30 text-green-300'
                          : 'border-slate-600 text-slate-400'
                    }`}
                    data-testid={`button-question-nav-${idx}`}
                  >
                    {idx + 1}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="text-center text-slate-400 text-sm">
            <p>Powered by Family OS</p>
          </div>
        </div>
      </div>
    </>
  );
}
