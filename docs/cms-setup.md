# 조이앤케어링 콘텐츠 관리자

## 운영자가 사용하는 방법

1. 배포 주소의 `/admin/`에서 GitHub로 로그인합니다. 지정된 GitHub 계정에 저장소 쓰기 권한이 있어야 합니다.
2. **홈페이지 → 첫 화면 및 외부 채널**에서 첫 화면의 제목, 설명, 사진과 채널 링크를 수정합니다. 브런치와 네이버 블로그 주소는 운영자가 입력한 뒤 표시됩니다. 기존 유튜브 주소는 기본값으로 등록했습니다.
3. **카테고리**에서 표시 이름과 영문 ID를 추가합니다. 이미 글에 연결한 카테고리 ID는 유지하고 표시 이름만 수정하세요. 카테고리를 삭제하면 기존 글은 그대로 공개되고 카테고리 표시만 사라집니다.
4. **게시글**에서 제목, 영문 URL ID(예: `study-guide`), 게시 날짜, 카테고리, 본문, 대표 사진을 입력합니다. 본문은 일반 텍스트입니다. 외부 글이나 영상을 연결하려면 서비스와 해당 HTTPS URL을 함께 입력합니다. 공개 페이지에는 외부 사이트로 이동하는 링크가 표시됩니다.
5. **게시**를 누르면 GitHub에 즉시 커밋됩니다. Pages에서 해당 커밋의 빌드가 성공하면 홈페이지 소식 목록과 게시글 URL에 반영됩니다. 수정과 삭제도 같은 방식으로 배포됩니다. 게시글을 삭제해도 공유 사진은 자동 삭제되지 않습니다. 다른 글이나 첫 화면이 쓰는 사진인지 확인한 후 **미디어**에서 정리하세요.

공개 가능한 글과 사용 권한이 있는 사진만 올리세요. 학생·가족의 이름, 연락처, 상담 기록이나 사진 같은 실제 고객 개인정보는 게시하거나 업로드하지 마세요. 공개 Git 이력에는 삭제 전 내용도 남을 수 있습니다. 사진은 JPEG, PNG, WebP, GIF, AVIF를 사용할 수 있고 파일당 25 MiB 이하여야 합니다. 첫 화면이나 게시글에 연결한 사진에 대체 텍스트를 입력하세요. 기존 상담 준비 화면은 입력을 브라우저에만 표시합니다.

## 1차 검증용 GitHub 및 Cloudflare 설정

이 저장소는 공개 저장소이며, 아래 설정은 GitHub OAuth 앱과 Cloudflare Pages·Functions 무료 범위에서 동작하도록 설계했습니다. `pages.dev` 주소를 쓰면 별도 도메인 등록비가 없습니다. Pages 무료 한도는 월 500회 빌드이며, OAuth 두 경로는 Workers 무료 요청 한도를 사용합니다. 사이트의 정적 파일 요청에는 OAuth Function이 실행되지 않습니다. [Pages 한도](https://developers.cloudflare.com/pages/platform/limits/) · [Workers 요금](https://developers.cloudflare.com/workers/platform/pricing/)

1. GitHub 저장소 관리자에게 `feature/cms-integration` 브랜치가 원격에 있는지 확인합니다. 대표 계정에 이 저장소의 쓰기 권한을 부여하고 GitHub 2단계 인증을 켭니다. 관리자 계정의 공개 숫자 ID는 `https://api.github.com/users/GITHUB_LOGIN` 응답의 `id`에서 확인합니다.
2. Cloudflare **Workers & Pages**에서 **Pages → Connect to Git**을 선택합니다. GitHub 앱 설치 범위를 이 저장소로 제한하고 별도의 검증용 프로젝트를 생성합니다. 이 검증 프로젝트의 **Production branch**는 `feature/cms-integration`으로 지정하고, 불필요한 Preview 빌드는 끕니다. 이 설정은 기존 운영 프로젝트와 `main`에 영향을 주지 않습니다. [Git 연결](https://developers.cloudflare.com/pages/get-started/git-integration/)
3. 프레임워크 프리셋은 **None**, 루트는 저장소의 루트, 빌드 명령은 `npm ci && npm run build`, 출력 디렉터리는 `dist`를 지정합니다. 빌드 Node 버전은 `.nvmrc`에 맞춰 24를 사용합니다. 프로젝트의 고정 HTTPS 주소를 확인합니다(예: `https://joy-cms-test.pages.dev`). 배포마다 달라지는 해시 주소 대신 이 고정 주소를 사용합니다.
4. 저장소 운영 담당자의 GitHub 계정에서 **Settings → Developer settings → OAuth Apps → New OAuth App**을 엽니다. Homepage URL은 위 고정 주소, Authorization callback URL은 그 주소에 `/api/cms/callback`을 붙인 전체 URL입니다. 생성 후 Client ID와 Client Secret을 확인합니다. [GitHub OAuth 앱 생성](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
5. Cloudflare Pages 프로젝트의 **Settings → Variables and Secrets → Production**에 다음 값을 추가합니다.

   | 이름 | 유형 | 값 |
   | --- | --- | --- |
   | `CMS_ORIGIN` | 일반 변수 | 고정 HTTPS 주소. 끝에 슬래시 없이 입력 |
   | `CMS_GITHUB_USER_IDS` | 일반 변수 | 승인할 GitHub 계정의 숫자 ID. 여러 명이면 쉼표로 구분 |
   | `GITHUB_CLIENT_ID` | 일반 변수 | GitHub OAuth 앱의 Client ID |
   | `GITHUB_CLIENT_SECRET` | Secret | GitHub OAuth 앱의 Client Secret |

   Client Secret은 Cloudflare의 암호화된 Secret에만 입력하세요. 변수 저장 후 해당 운영 브랜치에서 새 배포를 실행해 빌드와 Functions에 값을 적용합니다. [Pages 변수 및 Secret](https://developers.cloudflare.com/pages/functions/bindings/)

6. 고정 주소의 `/admin/`에 접속해 허용된 계정으로 로그인합니다. 별도의 미허용 계정은 콘텐츠 편집에 진입할 수 없는지 확인합니다. **CMS 연동 테스트**라는 가상의 글을 `cms-test-post` ID로 게시합니다. GitHub의 feature 브랜치에 생성된 커밋과 Cloudflare의 자동 배포가 같은 SHA인지 확인하고, 홈페이지와 `/posts/cms-test-post/`를 확인합니다. 글을 수정하고 삭제한 뒤 다시 자동 배포되는지 확인합니다.

GitHub OAuth 권한은 `public_repo`입니다. 이 앱의 로그인 과정은 계정 허용 목록과 이 저장소의 쓰기 권한을 검사하지만, GitHub OAuth 토큰 자체의 권한 범위는 로그인 계정이 접근 가능한 공개 저장소를 포함합니다. 가능한 한 이 사이트 전용 운영 계정을 사용하세요. 운영자를 제거할 때는 허용 목록과 GitHub 저장소 권한을 모두 갱신하고, 해당 계정의 **Authorized OAuth Apps**에서도 앱 권한을 철회하세요. 공개 페이지 및 관리자 로그인 화면은 공개되어 있고 로그인 성공 후에만 편집이 가능합니다.

운영 반영은 1차 검증 후 별도로 승인합니다. 운영 Pages 프로젝트가 `main`을 빌드한다면 CMS도 그 브랜치를 사용합니다. 이 구성은 직접 커밋 방식이므로 대상 브랜치의 보호 규칙이 직접 커밋을 허용하는 운영 방식을 정해야 합니다. 필수 PR 규칙을 유지할 경우 쓰기 실패를 우회하지 말고 편집 워크플로 구성을 별도로 검토합니다.

## 로컬 확인

```sh
npm ci
npm test
npm run build:local
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

별도 터미널의 같은 프로젝트 디렉터리에서 `BIND_HOST=127.0.0.1 MODE=fs npm run cms:local`을 실행합니다. 브라우저에서 `http://localhost:8080/admin/`을 열어 로컬 로그인 버튼으로 진입합니다. 이 모드는 별도 GitHub 인증 없이 작업 폴더에 파일을 저장하므로, 공개하거나 공유 네트워크에 바인딩하지 마세요. 임시 파일을 쓰려면 별도 테스트 복사본에서 실행하세요. 저장 후 `npm run build:local`을 다시 실행하면 변경된 공개 페이지를 확인할 수 있습니다. 일반 `npm run build`의 결과에는 로컬 백엔드가 꺼져 있습니다.

`content/homepage.json`, `content/posts/`, `content/categories/`는 편집할 콘텐츠이고 업로드는 `uploads/`에 저장됩니다. `index.html`과 `scripts/build.mjs`는 표현 구조와 렌더링을 관리합니다. 기존 `index.html`을 직접 열면 기본 시안을 볼 수 있고, CMS 편집 결과는 빌드한 `dist/`에 반영됩니다.
