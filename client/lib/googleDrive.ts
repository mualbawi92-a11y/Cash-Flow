import AsyncStorage from "@react-native-async-storage/async-storage";

const GDRIVE_TOKEN_KEY = "@mohaseb_gdrive_token";
const GDRIVE_REFRESH_TOKEN_KEY = "@mohaseb_gdrive_refresh_token";
const GDRIVE_USER_KEY = "@mohaseb_gdrive_user";
const GDRIVE_TOKEN_EXPIRY_KEY = "@mohaseb_gdrive_token_expiry";

export const DRIVE_BACKUP_FOLDER_NAME = "محاسب - نسخ احتياطي";
export const DRIVE_BACKUP_FILE_NAME = "mohaseb_backup.json";

export interface DriveUser {
  email: string;
  name: string;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size: string;
}

export async function saveGDriveToken(accessToken: string, expiresIn?: number): Promise<void> {
  await AsyncStorage.setItem(GDRIVE_TOKEN_KEY, accessToken);
  if (expiresIn) {
    const expiry = Date.now() + expiresIn * 1000;
    await AsyncStorage.setItem(GDRIVE_TOKEN_EXPIRY_KEY, String(expiry));
  }
}

export async function getGDriveToken(): Promise<string | null> {
  try {
    const token = await AsyncStorage.getItem(GDRIVE_TOKEN_KEY);
    const expiry = await AsyncStorage.getItem(GDRIVE_TOKEN_EXPIRY_KEY);
    if (!token) return null;
    if (expiry && Date.now() > Number(expiry)) {
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export async function saveGDriveUser(user: DriveUser): Promise<void> {
  await AsyncStorage.setItem(GDRIVE_USER_KEY, JSON.stringify(user));
}

export async function getGDriveUser(): Promise<DriveUser | null> {
  try {
    const data = await AsyncStorage.getItem(GDRIVE_USER_KEY);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export async function clearGDriveSession(): Promise<void> {
  await AsyncStorage.multiRemove([
    GDRIVE_TOKEN_KEY,
    GDRIVE_REFRESH_TOKEN_KEY,
    GDRIVE_USER_KEY,
    GDRIVE_TOKEN_EXPIRY_KEY,
  ]);
}

export async function fetchGDriveUserInfo(accessToken: string): Promise<DriveUser> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("فشل جلب معلومات المستخدم");
  const data = await res.json();
  return { email: data.email, name: data.name };
}

async function findOrCreateFolder(accessToken: string): Promise<string> {
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=name='${DRIVE_BACKUP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }
  const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: DRIVE_BACKUP_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  const folder = await createRes.json();
  return folder.id;
}

export async function backupToDrive(accessToken: string, backupData: string): Promise<void> {
  const folderId = await findOrCreateFolder(accessToken);

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=name='${DRIVE_BACKUP_FILE_NAME}' and '${folderId}' in parents and trashed=false&fields=files(id)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const searchData = await searchRes.json();
  const existingFileId = searchData.files?.[0]?.id;

  const metadata = {
    name: DRIVE_BACKUP_FILE_NAME,
    mimeType: "application/json",
    ...(!existingFileId ? { parents: [folderId] } : {}),
  };

  const boundary = "mohaseb_boundary_" + Date.now();
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: application/json",
    "",
    backupData,
    `--${boundary}--`,
  ].join("\r\n");

  const uploadUrl = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const method = existingFileId ? "PATCH" : "POST";

  const uploadRes = await fetch(uploadUrl, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!uploadRes.ok) {
    const err = await uploadRes.json();
    throw new Error(err?.error?.message || "فشل رفع النسخة الاحتياطية");
  }
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const folderId = await findOrCreateFolder(accessToken);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q='${folderId}' in parents and trashed=false&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  return data.files || [];
}

export async function downloadFromDrive(accessToken: string, fileId: string): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error("فشل تنزيل النسخة الاحتياطية");
  return await res.text();
}
