#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/prctl.h>

int main(int argc, char *argv[]) {
    if (argc != 2 || strlen(argv[1]) == 0 || strlen(argv[1]) > 15) {
        fprintf(stderr, "Invalid process name\n");
        return 1;
    }

    if (prctl(PR_SET_NAME, argv[1], 0, 0, 0) != 0) {
        perror("prctl");
        return 1;
    }

    for (;;) {
        pause();
    }

    return 0;
}