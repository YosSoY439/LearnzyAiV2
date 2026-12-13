package th.ac.mju.itsci.learnzy.tutor.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.DraftFeedbackRequest;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.DraftFeedbackResponse;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.OcrPageRequest;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.OcrPageResponse;
import th.ac.mju.itsci.learnzy.tutor.exception.ApiException;
import th.ac.mju.itsci.learnzy.tutor.security.TutorAuthHelper;
import th.ac.mju.itsci.learnzy.tutor.service.GeminiTutorClient;

@RestController
@RequestMapping("/api/tutor/internal")
public class TutorInternalController {

    private final TutorAuthHelper authHelper;
    private final GeminiTutorClient geminiTutorClient;

    public TutorInternalController(TutorAuthHelper authHelper, GeminiTutorClient geminiTutorClient) {
        this.authHelper = authHelper;
        this.geminiTutorClient = geminiTutorClient;
    }

    @PostMapping("/draft-feedback")
    public DraftFeedbackResponse generateDraftFeedback(
            @RequestBody DraftFeedbackRequest body,
            HttpServletRequest request
    ) {
        authHelper.requireInternalGatewaySecret(request);
        if (body == null || body.studentAnswer() == null || body.studentAnswer().isBlank()) {
            throw ApiException.badRequest("STUDENT_ANSWER_REQUIRED", "studentAnswer is required");
        }
        String feedback = geminiTutorClient.generateDraftFeedback(body);
        return new DraftFeedbackResponse(feedback);
    }

    @PostMapping("/ocr-page")
    public OcrPageResponse ocrPage(
            @RequestBody(required = false) OcrPageRequest body,
            HttpServletRequest request
    ) {
        authHelper.requireInternalGatewaySecret(request);
        if (body == null || body.imageBase64() == null || body.imageBase64().isBlank()) {
            return new OcrPageResponse("");
        }
        return new OcrPageResponse(geminiTutorClient.transcribePage(body.imageBase64(), body.mimeType()));
    }
}
