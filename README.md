# Education Agency Website

뉴질랜드 유학 안내 홈페이지 초안입니다. HTML, CSS, JavaScript로 구성된 정적 웹사이트입니다.

## 기능
- 반응형 화면
- 유학 프로그램 탭
- 자주 묻는 질문
- 상담 준비 내용 정리 (저장·전송 없음)
- 이메일·유튜브 링크 및 카카오톡 ID 복사

## 실행
세 파일을 같은 폴더에 두고 index.html을 브라우저에서 엽니다. 클립보드 기능은 HTTPS 또는 localhost 환경에서 사용하세요.

## 제작
Codex의 도움을 받아 제작하고 수정한 포트폴리오 프로젝트입니다.

## 이미지와 권리
풍경 사진은 기존 사이트에서 가져왔으며 페이지에 Unsplash로 표시되어 있습니다. 원본 사진의 개별 출처는 이 저장소에 기록되어 있지 않습니다. 로고 및 이미지에 대한 별도의 재사용 권한을 부여하지 않습니다.

---

A draft website introducing study options in New Zealand, built with HTML, CSS and JavaScript.

Features include responsive layouts, program tabs, FAQs, a local consultation planner, email and YouTube links, and KakaoTalk ID copying. The planner does not save or send selections.

Keep the three website files together and open index.html in a browser. Clipboard access requires HTTPS or localhost.

Created and revised with assistance from Codex as a portfolio project. The landscape image was inherited from the existing website, where it is credited to Unsplash; its individual source is not recorded here. No separate reuse permission is granted for the logo or images.

## 콘텐츠 관리자

대표 운영자와 배포 담당자는 [CMS 운영 가이드](docs/cms-setup.md)를 참고하세요. Cloudflare Pages 빌드는 `npm ci && npm run build`이며, 배포 폴더는 `dist`, 관리자 경로는 `/admin/`입니다.
