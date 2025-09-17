import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Edit, Save, X, Target } from "lucide-react";

export function GoalDescriptionTest() {
  const [isEditing, setIsEditing] = useState(false);
  const [description, setDescription] = useState("This is a test goal description. Edit me to test for typing interruptions.");
  const [draftDescription, setDraftDescription] = useState(description);

  const handleStartEdit = () => {
    setIsEditing(true);
    setDraftDescription(description);
  };

  const handleSave = () => {
    setDescription(draftDescription);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setDraftDescription(description);
    setIsEditing(false);
  };

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h2 className="text-xl font-bold mb-4">Goal Description Test (Isolated)</h2>
      
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-cyan-400" />
            Full Description
          </CardTitle>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleStartEdit}
            data-testid="button-edit-description-test"
          >
            <Edit className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          {isEditing ? (
            <div className="space-y-4">
              <Textarea
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                placeholder="Enter goal description..."
                className="min-h-32"
                data-testid="textarea-edit-description-test"
              />
              <div className="flex gap-2">
                <Button 
                  onClick={handleSave}
                  data-testid="button-save-description-test"
                >
                  <Save className="h-4 w-4 mr-2" />
                  Save
                </Button>
                <Button 
                  variant="outline" 
                  onClick={handleCancel}
                  data-testid="button-cancel-description-test"
                >
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="prose dark:prose-invert max-w-none">
              <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed" data-testid="text-description-display-test">
                {description || "No detailed description provided. Click the edit button to add more details about this goal."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-950/20 rounded border border-blue-200 dark:border-blue-800">
        <p className="text-sm text-blue-700 dark:text-blue-300">
          This is an isolated test of the goal description textarea without any complex dependencies, 
          context providers, or mutations that might cause re-renders.
        </p>
      </div>
    </div>
  );
}