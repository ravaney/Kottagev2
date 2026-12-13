import { UseQueryResult, useQuery } from "@tanstack/react-query";
import { get, ref } from "firebase/database";
import { IUser } from "../../public/QuickType";
import { database } from "../firebase";
import { isMockApiEnabled } from "../mockApi/config";
import { MOCK_ADMIN_EMAIL, MOCK_ADMIN_UID } from "../mockApi/session";
;

const mockAdminProfile: IUser = {
  uid: MOCK_ADMIN_UID,
  email: MOCK_ADMIN_EMAIL,
  firstName: 'Mock',
  lastName: 'Administrator',
  address: null,
  phoneNumber: '+1 876-000-0000',
  emailVerified: true,
  photoURL: '',
};

export const useGetAdditionalUserData = (uid: string|undefined): UseQueryResult<IUser | undefined,unknown> => {
  return useQuery({
    queryKey: ['user', uid],
    queryFn: async (): Promise<IUser| undefined> => {
      if (isMockApiEnabled()) return mockAdminProfile;
      const snapshot = await get(ref(database, 'users/' + uid));
        return snapshot.exists() ? (snapshot.val() as IUser) : undefined;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    enabled: isMockApiEnabled() || !!uid,
  });
};

