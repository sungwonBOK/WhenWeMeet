/**
 * 이 이벤트는 화면이 준비되기 전에 한 번만 올 수 있어서, 페이지가 열리자마자
 * 받아 둔다. layout에서 맨 먼저 실행한다.
 */
export const CAPTURE_INSTALL_PROMPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.wwmInstallPrompt=e;dispatchEvent(new Event("wwm-installable"))})`;
