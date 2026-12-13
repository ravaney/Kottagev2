import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth, signOut } from "../firebase";
import { isMockApiEnabled, setMockApiEnabled } from "../mockApi/config";

export const useSignOut = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async () => {
      if (isMockApiEnabled()) {
        setMockApiEnabled(false);
        return;
      }
      await signOut(auth);
    },
    onSuccess: () => {
      queryClient.clear();
    },
  });
};
