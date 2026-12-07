export type SignInErrorLocale = "id" | "en";

export function getSignInErrorMessage(code: unknown, locale: SignInErrorLocale) {
  const id = locale === "id";

  switch (typeof code === "string" ? code : "") {
    case "INVALID_EMAIL_OR_PASSWORD":
      return id
        ? "Email atau kata sandi salah. Periksa kembali dan coba lagi."
        : "Email or password is incorrect. Please check and try again.";
    case "EMAIL_NOT_VERIFIED":
      return id
        ? "Email Anda belum terverifikasi. Gunakan tautan verifikasi dari EXGARASI atau hubungi dukungan jika tidak menemukannya."
        : "Your email is not verified. Use the verification link from EXGARASI or contact support if you cannot find it.";
    case "INVALID_ORIGIN":
    case "INVALID_CALLBACK_URL":
      return id
        ? "Permintaan masuk tidak valid untuk domain ini. Muat ulang halaman dan coba lagi."
        : "This sign-in request is not valid for this domain. Reload the page and try again.";
    case "FAILED_TO_CREATE_SESSION":
    case "FAILED_TO_GET_SESSION":
      return id
        ? "Sesi masuk belum dapat dibuat. Coba lagi beberapa saat."
        : "Your sign-in session could not be created. Please try again shortly.";
    default:
      return id
        ? "Login gagal. Silakan coba lagi. Jika masalah berlanjut, hubungi dukungan."
        : "Sign-in failed. Please try again. Contact support if the problem continues.";
  }
}
