import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";

export function TextareaTest() {
  const [value, setValue] = useState("");
  
  return (
    <div className="p-8 max-w-md mx-auto">
      <h2 className="text-xl font-bold mb-4">Textarea Test</h2>
      <p className="mb-4 text-sm text-gray-600">
        Type continuously to test for interruptions:
      </p>
      
      {/* Basic shadcn Textarea */}
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2">Shadcn Textarea:</label>
        <Textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Type here to test for interruptions..."
          className="min-h-32"
          data-testid="textarea-shadcn"
        />
        <p className="mt-2 text-xs text-gray-500">Value: {value}</p>
      </div>
      
      {/* Native textarea for comparison */}
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2">Native Textarea:</label>
        <textarea
          defaultValue=""
          placeholder="Native textarea test..."
          className="w-full min-h-32 p-3 border border-gray-300 rounded-md"
          data-testid="textarea-native"
        />
      </div>
    </div>
  );
}